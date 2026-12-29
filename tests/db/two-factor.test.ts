import { randomBytes } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { Secret, TOTP } from "otpauth";
import { afterAll, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import * as s from "@/db/schema";
import { sendPasswordReset, setPasswordWithLink } from "@/modules/auth/account-links";
import { can, type Actor } from "@/modules/auth/authorization";
import { changePassword } from "@/modules/auth/change-password";
import { completeLogin, isChallengeOpen, logIn } from "@/modules/auth/login";
import { resolveActor } from "@/modules/auth/sessions";
import {
  confirmTwoFactor, disableTwoFactor, getTwoFactorPolicy, getTwoFactorState, renewRecoveryCodes, resetTwoFactor, setTwoFactorPolicy, startTwoFactor,
} from "@/modules/auth/two-factor";
import { setUserStatus } from "@/modules/users/administration";
import { actorWithRole, APP_URL, client, createAccount, lastEmail, openSession, randomPassword, tokenFromEmail } from "../setup/auth-fixtures";
import { createEvent } from "../setup/fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
afterAll(close);
const key = randomBytes(32).toString("base64url");

const codeAt = (secret: string, offsetSteps = 0) => new TOTP({ secret: Secret.fromBase32(secret) }).generate({ timestamp: Date.now() + offsetSteps * 30_000 });
/** Yeni 30 saniyelik adımı beklemek yerine son kullanılan adımı geriye alır. */
const passTime = (userId: string) => db.update(s.twoFactorCredentials).set({ lastUsedStep: 0 }).where(eq(s.twoFactorCredentials.userId, userId));
const wrong = (secret: string) => { const real = [-1, 0, 1].map((o) => codeAt(secret, o)); return ["111111", "222222", "333333", "444444"].find((c) => !real.includes(c))!; };

async function enroll(options: Parameters<typeof createAccount>[1] = {}) {
  const { user, password } = await createAccount(db, options);
  const { actor, token } = await openSession(db, user.id);
  await startTwoFactor(db, actor, password, client(), key);
  const state = await getTwoFactorState(db, actor, key);
  if (state.status !== "pending") throw new Error("Kurulum başlamadı");
  const codes = await confirmTwoFactor(db, actor, codeAt(state.secret), client(), key);
  await passTime(user.id);
  return { user, password, actor, token, secret: state.secret, codes };
}
async function challengeFor(account: { user: { email: string }; password: string }) {
  const result = await logIn(db, { email: account.user.email, password: account.password }, client());
  if (result.step !== "code") throw new Error("Kod istenmedi");
  return result.challenge;
}
const finish = (challenge: string, code: string) => completeLogin(db, { challenge, code }, client(), key);
const outcome = (promise: Promise<unknown>) => promise.then(() => "OK", (e) => e.code as string);

describe("kurulum", () => {
  it("şifre ister, ilk doğru kodla açılır, anahtar ve kodlar açık saklanmaz", async () => {
    const { user, password } = await createAccount(db);
    const [{ actor }, other] = [await openSession(db, user.id), await openSession(db, user.id)];
    expect(await outcome(startTwoFactor(db, actor, "yanlis", client(), key))).toBe("INVALID_CREDENTIALS");
    expect(await getTwoFactorState(db, actor, key)).toEqual({ status: "off" });

    await startTwoFactor(db, actor, password, client(), key);
    const state = await getTwoFactorState(db, actor, key);
    if (state.status !== "pending") throw new Error("beklenmeyen durum");
    // Kurulum bitmeden giriş değişmez.
    expect((await logIn(db, { email: user.email, password }, client())).step).toBe("done");
    expect(await outcome(confirmTwoFactor(db, actor, wrong(state.secret), client(), key))).toBe("INVALID_CREDENTIALS");
    const codes = await confirmTwoFactor(db, actor, codeAt(state.secret), client(), key);

    expect(codes).toHaveLength(10);
    expect(await getTwoFactorState(db, actor, key)).toEqual({ status: "enabled", recoveryCodesLeft: 10 });
    expect(await resolveActor(db, other.token)).toBeNull();
    const stored = JSON.stringify([
      await db.select().from(s.twoFactorCredentials).where(eq(s.twoFactorCredentials.userId, user.id)),
      await db.select().from(s.recoveryCodes).where(eq(s.recoveryCodes.userId, user.id)),
      await db.select().from(s.auditLogs).where(eq(s.auditLogs.actorId, user.id)),
    ]);
    for (const secret of [state.secret, ...codes, ...codes.map((c) => c.replaceAll("-", ""))]) expect(stored).not.toContain(secret);
    expect(await lastEmail(db, user.email, "İki aşamalı giriş açıldı")).toBeDefined();
    expect(await outcome(startTwoFactor(db, actor, password, client(), key))).toBe("CONFLICT");
  });

  it("süresi geçen kurulum tamamlanamaz", async () => {
    const { user, password } = await createAccount(db);
    const { actor } = await openSession(db, user.id);
    await startTwoFactor(db, actor, password, client(), key);
    const state = await getTwoFactorState(db, actor, key);
    await db.update(s.twoFactorCredentials).set({ createdAt: sql`now() - interval '16 minutes'` }).where(eq(s.twoFactorCredentials.userId, user.id));
    expect(await outcome(confirmTwoFactor(db, actor, codeAt((state as { secret: string }).secret), client(), key))).toBe("CONFLICT");
    expect(await getTwoFactorState(db, actor, key)).toEqual({ status: "off" });
  });
});

describe("giriş", () => {
  it("doğru şifre oturum açmaz; ara belirteç oturum yerine geçmez, kodla tamamlanır", async () => {
    const account = await enroll();
    const before = await db.$count(s.sessions, eq(s.sessions.userId, account.user.id));
    const challenge = await challengeFor(account);
    expect(await db.$count(s.sessions, eq(s.sessions.userId, account.user.id))).toBe(before);
    expect(await resolveActor(db, challenge)).toBeNull();
    expect(await outcome(finish(challenge, wrong(account.secret)))).toBe("INVALID_CREDENTIALS");
    const { token } = await finish(challenge, codeAt(account.secret));
    expect((await resolveActor(db, token))?.userId).toBe(account.user.id);
    expect(await outcome(finish(challenge, account.codes[0]))).toBe("INVALID_TOKEN");
  });

  it("aynı kod ikinci kez, önceki kod da sonradan kabul edilmez", async () => {
    const account = await enroll();
    const code = codeAt(account.secret);
    await finish(await challengeFor(account), code);
    expect(await outcome(finish(await challengeFor(account), code))).toBe("INVALID_CREDENTIALS");
    expect(await outcome(finish(await challengeFor(account), codeAt(account.secret, -1)))).toBe("INVALID_CREDENTIALS");
  });

  it("aynı kod veya kurtarma kodu eş zamanlı isteklerde yalnızca bir kez geçer", async () => {
    const account = await enroll();
    for (const code of [codeAt(account.secret), account.codes[3]]) {
      // Her istek kendi giriş belirtecini kullanır; engelleyen şey belirteç değil kodun harcanmış olmasıdır.
      const challenges = await Promise.all(Array.from({ length: 4 }, async (_, i) => {
        const token = randomBytes(32).toString("base64url");
        const { hashSecretToken } = await import("@/modules/auth/secret-token");
        await db.insert(s.oneTimeTokens).values({ userId: account.user.id, purpose: "login_challenge", tokenHash: hashSecretToken(token), expiresAt: sql`now() + make_interval(mins => ${i + 2})` });
        return token;
      }));
      const results = await Promise.all(challenges.map((c) => outcome(finish(c, code))));
      expect(results.filter((r) => r === "OK")).toHaveLength(1);
    }
  });

  it("kurtarma kodu bir kez geçer, kullanımı haber verilir", async () => {
    const account = await enroll();
    await finish(await challengeFor(account), account.codes[0].toLowerCase().replaceAll("-", " "));
    expect(await outcome(finish(await challengeFor(account), account.codes[0]))).toBe("INVALID_CREDENTIALS");
    expect(await getTwoFactorState(db, account.actor, key)).toMatchObject({ recoveryCodesLeft: 9 });
    expect((await lastEmail(db, account.user.email, "Kurtarma kodun kullanıldı")).body).toContain("9 kod");
  });

  it("kod denemesi hesaba göre sınırlıdır; yeni giriş başlatmak sınırı sıfırlamaz, sahibine haber gider", async () => {
    const account = await enroll();
    const bad = wrong(account.secret);
    const results = await Promise.all(Array.from({ length: 5 }, async () => outcome(finish(await challengeFor(account).catch(() => "x"), bad))));
    expect(results).not.toContain("OK");
    let last = "";
    for (let i = 0; i < 6 && last !== "TOO_MANY_ATTEMPTS"; i++) last = await outcome(finish(await challengeFor(account), bad));
    expect(last).toBe("TOO_MANY_ATTEMPTS");
    expect(await outcome(finish(await challengeFor(account), codeAt(account.secret)))).toBe("TOO_MANY_ATTEMPTS");
    expect(await lastEmail(db, account.user.email, "Hesabında hatalı kod denemeleri var")).toBeDefined();
  });

  it("ara adımın süresi dolar; yeni giriş, pasif hesap ve şifre değişimi onu geçersiz kılar", async () => {
    const account = await enroll();
    const first = await challengeFor(account);
    const second = await challengeFor(account);
    expect(await isChallengeOpen(db, first)).toBe(false);
    await db.update(s.oneTimeTokens).set({ expiresAt: sql`now() - interval '1 second'` }).where(and(eq(s.oneTimeTokens.userId, account.user.id), isNull(s.oneTimeTokens.usedAt)));
    expect(await outcome(finish(second, codeAt(account.secret)))).toBe("INVALID_TOKEN");
    const third = await challengeFor(account);
    await changePassword(db, account.actor, { currentPassword: account.password, newPassword: randomPassword() }, client());
    expect(await outcome(finish(third, codeAt(account.secret)))).toBe("INVALID_TOKEN");
    const other = await enroll();
    const pending = await challengeFor(other);
    const { actor: admin } = await openSession(db, (await createAccount(db, { isSystemAdmin: true })).user.id);
    await setUserStatus(db, admin, other.user.id, "inactive");
    expect(await outcome(finish(pending, codeAt(other.secret)))).toBe("INVALID_TOKEN");
  });

  it("şifre sıfırlama iki aşamalı girişi atlatmaz", async () => {
    const account = await enroll();
    const pending = await challengeFor(account);
    await sendPasswordReset(db, account.user.email, APP_URL);
    const password = randomPassword();
    await setPasswordWithLink(db, { token: await tokenFromEmail(db, account.user.email, "Şifreni sıfırla"), password });
    expect(await isChallengeOpen(db, pending)).toBe(false);
    expect((await logIn(db, { email: account.user.email, password }, client())).step).toBe("code");
  });
});

describe("ayar değişikliği", () => {
  it("kapatma ve yenileme hem şifre hem kod ister", async () => {
    const account = await enroll();
    const change = (password: string, code: string) => ({ password, code });
    for (const action of [disableTwoFactor, renewRecoveryCodes]) {
      expect(await outcome(action(db, account.actor, change("yanlis", codeAt(account.secret)), client(), key))).toBe("INVALID_CREDENTIALS");
      expect(await outcome(action(db, account.actor, change(account.password, wrong(account.secret)), client(), key))).toBe("INVALID_CREDENTIALS");
    }
    const renewed = await renewRecoveryCodes(db, account.actor, change(account.password, codeAt(account.secret)), client(), key);
    expect(renewed).toHaveLength(10);
    expect(await outcome(disableTwoFactor(db, account.actor, change(account.password, account.codes[1]), client(), key))).toBe("INVALID_CREDENTIALS");
    await disableTwoFactor(db, account.actor, change(account.password, renewed[1]), client(), key);
    expect((await logIn(db, { email: account.user.email, password: account.password }, client())).step).toBe("done");
    expect(await db.$count(s.recoveryCodes, eq(s.recoveryCodes.userId, account.user.id))).toBe(0);
  });

  it("yalnızca sistem yöneticisi sıfırlar; oturumlar kapanır, kayıt ve bildirim oluşur", async () => {
    const account = await enroll();
    const { actor: organizer } = await actorWithRole(db, (await createEvent(db)).id, "organizer");
    const admin = await enroll({ isSystemAdmin: true });
    const input = { userId: account.user.id, reason: "Telefonunu kaybetti, kimliği yüz yüze doğrulandı" };
    expect(await outcome(resetTwoFactor(db, organizer, input))).toBe("FORBIDDEN");
    expect(await outcome(resetTwoFactor(db, account.actor, input))).toBe("FORBIDDEN");
    expect(await outcome(resetTwoFactor(db, admin.actor, { ...input, userId: admin.user.id }))).toBe("FORBIDDEN");
    const pending = await challengeFor(account);
    await resetTwoFactor(db, admin.actor, input);
    expect(await resolveActor(db, account.token)).toBeNull();
    expect(await isChallengeOpen(db, pending)).toBe(false);
    expect((await logIn(db, { email: account.user.email, password: account.password }, client())).step).toBe("done");
    const [log] = await db.select().from(s.auditLogs).where(and(eq(s.auditLogs.action, "auth.two_factor_reset"), eq(s.auditLogs.targetId, account.user.id)));
    expect(log).toMatchObject({ actorId: admin.user.id, changes: { reason: input.reason } });
    expect(await lastEmail(db, account.user.email, "İki aşamalı girişin sıfırlandı")).toBeDefined();
    const notices = await db.select().from(s.notifications).where(eq(s.notifications.userId, account.user.id));
    expect(notices.map((n) => n.content.title)).toContain("İki aşamalı girişin sıfırlandı");
    expect(await outcome(resetTwoFactor(db, admin.actor, input))).toBe("CONFLICT");
  });
});

it("zorunluluk yalnızca açmamış yönetici ve organizatörü durdurur, varsayılan kapalıdır", async () => {
  const event = await createEvent(db);
  const [organizer, jury] = [await actorWithRole(db, event.id, "organizer"), await actorWithRole(db, event.id, "jury")];
  const admin = await enroll({ isSystemAdmin: true });
  const plainAdmin = await createAccount(db, { isSystemAdmin: true });
  const plain = await openSession(db, plainAdmin.user.id);
  expect(plain.actor.mustEnableTwoFactor).toBe(false);
  expect(await outcome(setTwoFactorPolicy(db, organizer.actor, true))).toBe("FORBIDDEN");
  // Ayar bütün hesapları etkilediği için geri alınan transaction içinde denenir; diğer testler görmez.
  const undo = new Error("geri al");
  await db.transaction(async (raw) => {
    const tx = raw as unknown as Database;
    expect(await outcome(setTwoFactorPolicy(tx, plain.actor, true))).toBe("CONFLICT");
    await setTwoFactorPolicy(tx, admin.actor, true);
    const again = async (token: string) => (await resolveActor(tx, token)) as Actor;
    expect(await again(admin.token)).toMatchObject({ mustEnableTwoFactor: false });
    expect(await again(jury.token)).toMatchObject({ mustEnableTwoFactor: false });
    const blocked = await again(organizer.token);
    expect(blocked.mustEnableTwoFactor).toBe(true);
    expect(can(blocked, "event.manage", { eventId: event.id })).toBe(false);
    expect(can(await again(plain.token), "users.manage")).toBe(false);
    const policy = await getTwoFactorPolicy(tx, admin.actor);
    expect(policy.isRequired).toBe(true);
    expect(policy.missing.map((p) => p.id)).toEqual(expect.arrayContaining([organizer.user.id, plainAdmin.user.id]));
    expect(policy.missing.map((p) => p.id)).not.toContain(admin.user.id);
    expect(policy.missing.map((p) => p.id)).not.toContain(jury.user.id);
    throw undo;
  }).catch((error) => { if (error !== undo) throw error; });
});

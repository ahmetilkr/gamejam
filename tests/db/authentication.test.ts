import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import { isAccountLinkUsable, registerResetRequest, sendPasswordReset, setPasswordWithLink } from "@/modules/auth/account-links";
import { changePassword } from "@/modules/auth/change-password";
import { logIn } from "@/modules/auth/login";
import { endSession, resolveActor, revokeOwnSessions, revokeSession } from "@/modules/auth/sessions";
import { APP_URL, client, createAccount, lastEmail, openSession, randomPassword, tokenFromEmail } from "../setup/auth-fixtures";
import { createUser } from "../setup/fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
afterAll(close);

const reset = "Şifreni sıfırla";
const requestReset = async (email: string) => {
  await sendPasswordReset(db, email, APP_URL);
  return tokenFromEmail(db, email, reset);
};

describe("giriş", () => {
  it("doğru şifreyle oturum açar; ne şifre ne belirteç açık saklanır", async () => {
    const { user, password } = await createAccount(db);
    const { token } = await logIn(db, { email: ` ${user.email.toUpperCase()} `, password }, client());
    expect((await resolveActor(db, token))?.userId).toBe(user.id);
    expect(user.passwordHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    const [session] = await db.select().from(s.sessions).where(eq(s.sessions.userId, user.id));
    expect(JSON.stringify(session)).not.toContain(token);
  });

  it("yanlış şifre, olmayan, pasif ve etkinleştirilmemiş hesapta aynı hatayı verir", async () => {
    const { user } = await createAccount(db);
    const inactive = await createAccount(db, { status: "inactive" });
    const unactivated = await createUser(db);
    const errors = await Promise.all([
      { email: user.email, password: randomPassword() },
      { email: "yok@example.test", password: randomPassword() },
      { email: inactive.user.email, password: inactive.password },
      { email: unactivated.email, password: randomPassword() },
    ].map((input) => logIn(db, input, client()).then(() => null, (e) => ({ code: e.code, message: e.message }))));
    expect(errors[0]).toMatchObject({ code: "INVALID_CREDENTIALS" });
    expect(new Set(errors.map((e) => JSON.stringify(e))).size).toBe(1);
  });
});

describe("hız sınırı (22.10)", () => {
  const attempt = (email: string, password: string, from = client()) =>
    logIn(db, { email, password }, from).then(() => "OK", (e) => e.code as string);

  it("5 hatadan sonra doğru şifreyi de farklı adresten bile reddeder", async () => {
    const { user, password } = await createAccount(db);
    for (let i = 0; i < 5; i++) expect(await attempt(user.email, "yanlis")).toBe("INVALID_CREDENTIALS");
    expect(await attempt(user.email, password)).toBe("TOO_MANY_ATTEMPTS");
  });

  it("eş zamanlı denemeyle aşılamaz", async () => {
    const { user } = await createAccount(db);
    const results = await Promise.all(Array.from({ length: 12 }, () => attempt(user.email, "yanlis")));
    expect(results.filter((r) => r === "INVALID_CREDENTIALS").length).toBeLessThanOrEqual(5);
    expect(results).toContain("TOO_MANY_ATTEMPTS");
  });

  it("olmayan hesapta da aynı biçimde işler", async () => {
    const email = `yok-${randomPassword()}@example.test`;
    for (let i = 0; i < 5; i++) await attempt(email, "yanlis");
    expect(await attempt(email, "yanlis")).toBe("TOO_MANY_ATTEMPTS");
  });

  it("aynı adresten farklı hesaplara yapılan denemeleri sınırlar", async () => {
    const from = client();
    await db.insert(s.loginAttempts).values(
      Array.from({ length: 30 }, (_, i) => ({ email: `tarama-${i}@example.test`, ip: from.ip, succeeded: false })),
    );
    expect(await attempt("baska@example.test", "yanlis", from)).toBe("TOO_MANY_ATTEMPTS");
  });

  it("süre geçince ve başarılı girişte sayaç sıfırlanır", async () => {
    const { user, password } = await createAccount(db);
    for (let i = 0; i < 5; i++) await attempt(user.email, "yanlis");
    await db.update(s.loginAttempts).set({ createdAt: sql`now() - interval '16 minutes'` })
      .where(eq(s.loginAttempts.email, user.email));
    expect(await attempt(user.email, password)).toBe("OK");
    for (let i = 0; i < 5; i++) expect(await attempt(user.email, "yanlis")).toBe("INVALID_CREDENTIALS");
  });

  it("sıfırlama isteklerini de sınırlar", async () => {
    for (let i = 0; i < 3; i++) await registerResetRequest(db, "istek@example.test", client().ip);
    await expect(registerResetRequest(db, "istek@example.test", client().ip)).rejects.toMatchObject({ code: "TOO_MANY_ATTEMPTS" });
  });
});

describe("oturum (22.2, 22.3)", () => {
  const change = (userId: string, values: object) => db.update(s.sessions).set(values).where(eq(s.sessions.userId, userId));

  it.each([
    ["süresi dolmuş", { expiresAt: sql`now() - interval '1 second'` }],
    ["boşta kalmış", { lastSeenAt: sql`now() - interval '61 minutes'` }],
  ])("%s oturumu kabul etmez", async (_, values) => {
    const { user } = await createAccount(db);
    const { token } = await openSession(db, user.id);
    await change(user.id, values);
    expect(await resolveActor(db, token)).toBeNull();
  });

  it("kullanıldıkça boşta kalma süresini yeniler", async () => {
    const { user } = await createAccount(db);
    const { token } = await openSession(db, user.id);
    await change(user.id, { lastSeenAt: sql`now() - interval '30 minutes'` });
    await resolveActor(db, token);
    const [row] = await db.select({ fresh: sql<boolean>`${s.sessions.lastSeenAt} > now() - interval '1 minute'` })
      .from(s.sessions).where(eq(s.sessions.userId, user.id));
    expect(row.fresh).toBe(true);
  });

  it("çıkış yalnızca o oturumu, toplu iptal diğerlerini kapatır", async () => {
    const { user } = await createAccount(db);
    const [a, b, c] = [await openSession(db, user.id), await openSession(db, user.id), await openSession(db, user.id)];
    await endSession(db, a.token);
    expect(await resolveActor(db, a.token)).toBeNull();
    expect(await resolveActor(db, b.token)).not.toBeNull();
    await revokeOwnSessions(db, b.actor, { keepCurrent: true });
    expect(await resolveActor(db, b.token)).not.toBeNull();
    expect(await resolveActor(db, c.token)).toBeNull();
    await revokeOwnSessions(db, b.actor, { keepCurrent: false });
    expect(await resolveActor(db, b.token)).toBeNull();
  });

  it("başkasının oturumunu iptal ettirmez (IDOR)", async () => {
    const [victim, attacker] = [await createAccount(db), await createAccount(db, { isSystemAdmin: true })];
    const target = await openSession(db, victim.user.id);
    const { actor } = await openSession(db, attacker.user.id);
    await expect(revokeSession(db, actor, target.actor.sessionId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await resolveActor(db, target.token)).not.toBeNull();
    await revokeSession(db, target.actor, target.actor.sessionId);
    expect(await resolveActor(db, target.token)).toBeNull();
  });
});

describe("tek kullanımlık bağlantı (22.5, 26.05)", () => {
  it("şifreyi değiştirir, oturumları kapatır ve ikinci kullanımda reddedilir", async () => {
    const { user, password } = await createAccount(db, { mustChangePassword: true });
    const { token: session } = await openSession(db, user.id);
    const token = await requestReset(user.email);
    const next = randomPassword();
    await setPasswordWithLink(db, { token, password: next });
    expect(await resolveActor(db, session)).toBeNull();
    await expect(logIn(db, { email: user.email, password }, client())).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
    expect((await logIn(db, { email: user.email, password: next }, client())).mustChangePassword).toBe(false);
    await expect(setPasswordWithLink(db, { token, password: randomPassword() })).rejects.toMatchObject({ code: "INVALID_TOKEN" });
    expect(await lastEmail(db, user.email, "Şifren değiştirildi")).toBeDefined();
  });

  it("aynı anda iki kez kullanılırsa yalnızca biri başarılı olur", async () => {
    const { user } = await createAccount(db);
    const token = await requestReset(user.email);
    const passwords = Array.from({ length: 5 }, randomPassword);
    const results = await Promise.allSettled(passwords.map((password) => setPasswordWithLink(db, { token, password })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const winner = passwords[results.findIndex((r) => r.status === "fulfilled")];
    await expect(logIn(db, { email: user.email, password: winner }, client())).resolves.toBeDefined();
  });

  it("süresi dolunca, yenisi istenince veya hesap pasifleşince geçersizdir", async () => {
    const { user } = await createAccount(db);
    const first = await requestReset(user.email);
    const second = await requestReset(user.email);
    expect(await isAccountLinkUsable(db, first)).toBe(false);
    expect(await isAccountLinkUsable(db, second)).toBe(true);
    await db.update(s.users).set({ status: "inactive" }).where(eq(s.users.id, user.id));
    await expect(setPasswordWithLink(db, { token: second, password: randomPassword() })).rejects.toMatchObject({ code: "INVALID_TOKEN" });
    await db.update(s.oneTimeTokens).set({ expiresAt: sql`now() - interval '1 second'` }).where(eq(s.oneTimeTokens.userId, user.id));
    expect(await isAccountLinkUsable(db, second)).toBe(false);
  });

  it("zayıf şifre bağlantıyı harcamaz", async () => {
    const { user } = await createAccount(db);
    const token = await requestReset(user.email);
    await expect(setPasswordWithLink(db, { token, password: "kisa" })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect(await isAccountLinkUsable(db, token)).toBe(true);
  });

  it("olmayan ve pasif hesap için e-posta üretmez, hata da vermez", async () => {
    const { user } = await createAccount(db, { status: "inactive" });
    await sendPasswordReset(db, user.email, APP_URL);
    await sendPasswordReset(db, "hic-yok@example.test", APP_URL);
    expect(await lastEmail(db, user.email, reset)).toBeUndefined();
    expect(await lastEmail(db, "hic-yok@example.test", reset)).toBeUndefined();
  });
});

describe("şifre değiştirme", () => {
  it("bütün eski oturumları kapatır ve yeni oturum verir", async () => {
    const { user, password } = await createAccount(db, { mustChangePassword: true });
    const [current, other] = [await openSession(db, user.id), await openSession(db, user.id)];
    const token = await changePassword(db, current.actor, { currentPassword: password, newPassword: randomPassword() }, client());
    expect(await resolveActor(db, current.token)).toBeNull();
    expect(await resolveActor(db, other.token)).toBeNull();
    expect((await resolveActor(db, token))?.mustChangePassword).toBe(false);
  });

  it("mevcut şifre yanlışsa veya yeni şifre aynıysa reddeder", async () => {
    const { user, password } = await createAccount(db);
    const { actor } = await openSession(db, user.id);
    await expect(changePassword(db, actor, { currentPassword: "yanlis", newPassword: randomPassword() }, client()))
      .rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
    await expect(changePassword(db, actor, { currentPassword: password, newPassword: password }, client()))
      .rejects.toMatchObject({ code: "INVALID_INPUT" });
  });
});

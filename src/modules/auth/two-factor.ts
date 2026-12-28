import { and, asc, eq, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { eventRoles, recoveryCodes, systemSettings, twoFactorCredentials, users } from "@/db/schema";
import { normalizeEmail } from "@/lib/email-address";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { queueEmail } from "../email/outbox";
import { notifyUsers } from "../notifications/notify";
import { expireOpenTokens } from "./account-links";
import { authorize, type Actor } from "./authorization";
import { RECOVERY_CODE_COUNT, TWO_FACTOR_SETUP_MINUTES } from "./config";
import { hashPassword, verifyPassword } from "./password";
import { markAttemptSucceeded, registerAttempt } from "./rate-limit";
import { revokeUserSessions, type ClientInfo } from "./sessions";
import { createRecoveryCode, createTotpSecret, createTotpUri, decryptSecret, encryptSecret, matchTotpStep, normalizeCode } from "./totp";

type Person = { id: string; email: string };
const wrongCode = () => new AppError("INVALID_CREDENTIALS", "Kod hatalı veya daha önce kullanılmış. Uygulamada görünen yeni kodu dene.");
const isConfirmed = isNotNull(twoFactorCredentials.confirmedAt);

/** Uygulama içi bildirim ve e-posta birlikte gider: ele geçirilen oturumda bildirim silinse de e-posta kalır. */
async function notifySecurityChange(tx: Transaction, user: Person, title: string, body: string) {
  await notifyUsers(tx, [user.id], { type: "security", eventId: null, title, body, href: "/profil/iki-asamali" });
  await queueEmail(tx, { recipient: user.email, subject: title, body, idempotencyKey: `security:${crypto.randomUUID()}` });
}

export async function hasTwoFactor(db: Database | Transaction, userId: string) {
  return (await db.$count(twoFactorCredentials, and(eq(twoFactorCredentials.userId, userId), isConfirmed))) === 1;
}

/**
 * Kodu harcar. Kullanıcı satırı çağıran tarafından kilitlenmiş olmalıdır. Uygulama kodunda son kullanılan adım koşullu
 * güncellenir; aynı kod, aynı anda iki istekle gelse de bir kez geçer (RFC 6238, 5.2).
 */
export async function consumeSecondFactor(tx: Transaction, user: Person, input: string, key: string) {
  const code = normalizeCode(input);
  if (/^\d{6}$/.test(code)) {
    const [credential] = await tx.select().from(twoFactorCredentials).where(and(eq(twoFactorCredentials.userId, user.id), isConfirmed));
    const step = credential && matchTotpStep(decryptSecret(credential.secretEncrypted, key, user.id), code);
    if (!step) return false;
    const used = await tx.update(twoFactorCredentials).set({ lastUsedStep: step })
      .where(and(eq(twoFactorCredentials.userId, user.id), or(isNull(twoFactorCredentials.lastUsedStep), lt(twoFactorCredentials.lastUsedStep, step))))
      .returning({ userId: twoFactorCredentials.userId });
    return used.length === 1;
  }
  if (!/^[A-Z2-7]{16}$/.test(code)) return false;
  const open = await tx.select().from(recoveryCodes).where(and(eq(recoveryCodes.userId, user.id), isNull(recoveryCodes.usedAt)));
  const matches = await Promise.all(open.map((row) => verifyPassword(row.codeHash, code)));
  const match = open[matches.indexOf(true)];
  if (!match) return false;
  const used = await tx.update(recoveryCodes).set({ usedAt: sql`now()` })
    .where(and(eq(recoveryCodes.id, match.id), isNull(recoveryCodes.usedAt))).returning({ id: recoveryCodes.id });
  if (!used.length) return false;
  await notifySecurityChange(tx, user, "Kurtarma kodun kullanıldı",
    `Hesabında bir kurtarma kodu kullanıldı, geriye ${open.length - 1} kod kaldı. Bunu sen yapmadıysan hemen şifreni değiştir ve kodları yenile.`);
  await writeAudit(tx, { actorId: user.id, action: "auth.recovery_code_used", targetTable: "users", targetId: user.id, changes: { remaining: open.length - 1 } });
  return true;
}

/** Kod denemesini sınırlar. Sınıra takılmak, şifrenin başkasında olduğunu gösterebilir; hesap sahibine haber verilir. */
export async function registerCodeAttempt(db: Database, user: Person, client: ClientInfo) {
  const attempt = { kind: "second_factor", email: normalizeEmail(user.email), ip: client.ip } as const;
  try {
    return { id: await registerAttempt(db, attempt), attempt };
  } catch (error) {
    if (error instanceof AppError) await db.transaction((tx) => queueEmail(tx, {
      recipient: user.email, subject: "Hesabında hatalı kod denemeleri var",
      idempotencyKey: `second_factor_alert:${user.id}:${new Date().toISOString().slice(0, 13)}`,
      body: "Hesabının doğrulama kodu üst üste yanlış girildi. Bunu sen yapmadıysan şifreni bilen biri olabilir; hemen şifreni değiştir.",
    }));
    throw error;
  }
}

/** Açık oturum yeterli sayılmaz; iki aşamalı giriş ayarı değişmeden önce şifre yeniden sorulur. */
async function assertPassword(db: Database, actor: Actor, password: string, client: ClientInfo) {
  const attempt = { kind: "password_change", email: normalizeEmail(actor.email), ip: client.ip } as const;
  const attemptId = await registerAttempt(db, attempt);
  const [user] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, actor.userId));
  if (!(await verifyPassword(user?.passwordHash, password))) throw new AppError("INVALID_CREDENTIALS", "Şifre hatalı.");
  await db.transaction((tx) => markAttemptSucceeded(tx, attemptId, attempt));
}

async function lockUser(tx: Transaction, userId: string): Promise<Person> {
  const [user] = await tx.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, userId)).for("update");
  if (!user) throw new AppError("NOT_FOUND", "Kullanıcı bulunamadı.");
  return user;
}

/** Kodlar yalnızca burada, bir kez döner; veritabanında Argon2id özetleri kalır. */
async function replaceRecoveryCodes(tx: Transaction, userId: string) {
  const codes = Array.from({ length: RECOVERY_CODE_COUNT }, createRecoveryCode);
  const hashes = await Promise.all(codes.map((code) => hashPassword(normalizeCode(code))));
  await tx.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId));
  await tx.insert(recoveryCodes).values(hashes.map((codeHash) => ({ userId, codeHash })));
  return codes;
}

const isSetupOpen = and(isNull(twoFactorCredentials.confirmedAt), sql`${twoFactorCredentials.createdAt} > now() - make_interval(mins => ${TWO_FACTOR_SETUP_MINUTES})`);

/** Anahtar yalnızca kurulum sürerken okunur; etkinleşince bir daha gösterilmez. */
export async function getTwoFactorState(db: Database, actor: Actor, key: string) {
  if (await hasTwoFactor(db, actor.userId)) {
    const left = await db.$count(recoveryCodes, and(eq(recoveryCodes.userId, actor.userId), isNull(recoveryCodes.usedAt)));
    return { status: "enabled" as const, recoveryCodesLeft: left };
  }
  const [pending] = await db.select().from(twoFactorCredentials).where(and(eq(twoFactorCredentials.userId, actor.userId), isSetupOpen));
  if (!pending) return { status: "off" as const };
  const secret = decryptSecret(pending.secretEncrypted, key, actor.userId);
  return { status: "pending" as const, secret, uri: createTotpUri(secret, actor.email) };
}

export async function startTwoFactor(db: Database, actor: Actor, password: string, client: ClientInfo, key: string) {
  await assertPassword(db, actor, password, client);
  const secretEncrypted = encryptSecret(createTotpSecret(), key, actor.userId);
  const saved = await db.insert(twoFactorCredentials).values({ userId: actor.userId, secretEncrypted })
    .onConflictDoUpdate({
      target: twoFactorCredentials.userId, set: { secretEncrypted, createdAt: sql`now()`, lastUsedStep: null },
      setWhere: isNull(twoFactorCredentials.confirmedAt),
    }).returning({ userId: twoFactorCredentials.userId });
  if (!saved.length) throw new AppError("CONFLICT", "İki aşamalı giriş zaten açık.");
}

/** İlk doğru kod etkinleştirir, diğer oturumları kapatır ve kurtarma kodlarını döndürür. */
export async function confirmTwoFactor(db: Database, actor: Actor, code: string, client: ClientInfo, key: string) {
  const { id, attempt } = await registerCodeAttempt(db, { id: actor.userId, email: actor.email }, client);
  return db.transaction(async (tx) => {
    const user = await lockUser(tx, actor.userId);
    const [pending] = await tx.select().from(twoFactorCredentials).where(and(eq(twoFactorCredentials.userId, user.id), isSetupOpen));
    if (!pending) throw new AppError("CONFLICT", "Kurulumun süresi doldu. Baştan başla.");
    const step = matchTotpStep(decryptSecret(pending.secretEncrypted, key, user.id), normalizeCode(code));
    if (step === null) throw wrongCode();
    await tx.update(twoFactorCredentials).set({ confirmedAt: sql`now()`, lastUsedStep: step }).where(eq(twoFactorCredentials.userId, user.id));
    const codes = await replaceRecoveryCodes(tx, user.id);
    await revokeUserSessions(tx, user.id, actor.sessionId);
    await markAttemptSucceeded(tx, id, attempt);
    await notifySecurityChange(tx, user, "İki aşamalı giriş açıldı", "Hesabında iki aşamalı giriş açıldı. Bunu sen yapmadıysan sistem yöneticisine haber ver.");
    await writeAudit(tx, { actorId: user.id, action: "auth.two_factor_enabled", targetTable: "users", targetId: user.id });
    return codes;
  });
}

/** Şifre ve kod birlikte doğrulanmadan ayar değişmez. */
async function withBothFactors<T>(
  db: Database, actor: Actor, input: { password: string; code: string }, client: ClientInfo, key: string, change: (tx: Transaction, user: Person) => Promise<T>,
) {
  await assertPassword(db, actor, input.password, client);
  const { id, attempt } = await registerCodeAttempt(db, { id: actor.userId, email: actor.email }, client);
  return db.transaction(async (tx) => {
    const user = await lockUser(tx, actor.userId);
    if (!(await consumeSecondFactor(tx, user, input.code, key))) throw wrongCode();
    await markAttemptSucceeded(tx, id, attempt);
    return change(tx, user);
  });
}

const removeTwoFactor = async (tx: Transaction, userId: string) => {
  await tx.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId));
  return (await tx.delete(twoFactorCredentials).where(eq(twoFactorCredentials.userId, userId)).returning({ confirmedAt: twoFactorCredentials.confirmedAt }))
    .some((row) => row.confirmedAt);
};

export const disableTwoFactor = (db: Database, actor: Actor, input: { password: string; code: string }, client: ClientInfo, key: string) =>
  withBothFactors(db, actor, input, client, key, async (tx, user) => {
    await removeTwoFactor(tx, user.id);
    await notifySecurityChange(tx, user, "İki aşamalı giriş kapatıldı", "Hesabında iki aşamalı giriş kapatıldı. Bunu sen yapmadıysan hemen şifreni değiştir.");
    await writeAudit(tx, { actorId: user.id, action: "auth.two_factor_disabled", targetTable: "users", targetId: user.id });
  });

export const renewRecoveryCodes = (db: Database, actor: Actor, input: { password: string; code: string }, client: ClientInfo, key: string) =>
  withBothFactors(db, actor, input, client, key, async (tx, user) => {
    const codes = await replaceRecoveryCodes(tx, user.id);
    await notifySecurityChange(tx, user, "Kurtarma kodların yenilendi", "Eski kurtarma kodların artık geçmez. Bunu sen yapmadıysan hemen şifreni değiştir.");
    await writeAudit(tx, { actorId: user.id, action: "auth.recovery_codes_renewed", targetTable: "users", targetId: user.id });
    return codes;
  });

/** Telefonunu ve kurtarma kodlarını kaybeden kişi için. Şifre değişmez; kişi yine şifresiyle girer. */
export async function resetTwoFactor(db: Database, actor: Actor, input: { userId: string; reason: string }) {
  authorize(actor, "users.manage");
  if (input.userId === actor.userId) throw new AppError("FORBIDDEN", "Kendi hesabını buradan sıfırlayamazsın. Profil sayfasını kullan veya başka bir yöneticiden iste.");
  await db.transaction(async (tx) => {
    const user = await lockUser(tx, input.userId);
    if (!(await removeTwoFactor(tx, user.id))) throw new AppError("CONFLICT", "Bu hesapta iki aşamalı giriş açık değil.");
    await revokeUserSessions(tx, user.id);
    await expireOpenTokens(tx, user.id);
    await notifySecurityChange(tx, user, "İki aşamalı girişin sıfırlandı",
      "Bir sistem yöneticisi hesabındaki iki aşamalı girişi kaldırdı ve açık oturumlarını kapattı. Bunu sen istemediysen şifreni değiştir ve yöneticiye haber ver.");
    await writeAudit(tx, { actorId: actor.userId, action: "auth.two_factor_reset", targetTable: "users", targetId: user.id, changes: { reason: input.reason } });
  });
}

/** Yönetici veya etkin organizatör rolü olan hesap. */
const isStaff = or(eq(users.isSystemAdmin, true), sql`exists (select 1 from ${eventRoles} r where r.user_id = ${users.id} and r.role = 'organizer' and r.revoked_at is null)`);

export async function getTwoFactorPolicy(db: Database, actor: Actor) {
  authorize(actor, "users.manage");
  const [settings] = await db.select().from(systemSettings);
  const missing = await db.select({ id: users.id, fullName: users.fullName }).from(users)
    .leftJoin(twoFactorCredentials, and(eq(twoFactorCredentials.userId, users.id), isConfirmed))
    .where(and(eq(users.status, "active"), isStaff, isNull(twoFactorCredentials.userId))).orderBy(asc(users.fullName), asc(users.id));
  return { isRequired: settings?.requireStaffTwoFactor ?? false, missing };
}

export async function setTwoFactorPolicy(db: Database, actor: Actor, isRequired: boolean) {
  authorize(actor, "users.manage");
  await db.transaction(async (tx) => {
    if (isRequired && !(await hasTwoFactor(tx, actor.userId))) {
      throw new AppError("CONFLICT", "Önce kendi hesabında iki aşamalı girişi aç.");
    }
    await tx.insert(systemSettings).values({ requireStaffTwoFactor: isRequired })
      .onConflictDoUpdate({ target: systemSettings.id, set: { requireStaffTwoFactor: isRequired, updatedAt: sql`now()` } });
    await writeAudit(tx, { actorId: actor.userId, action: "settings.two_factor_policy_changed", targetTable: "system_settings", changes: { isRequired } });
  });
}

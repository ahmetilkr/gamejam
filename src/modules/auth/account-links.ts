import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { oneTimeTokens, users } from "@/db/schema";
import { normalizeEmail } from "@/lib/email-address";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { queueEmail } from "../email/outbox";
import { queueTemplateEmail } from "../email/templates";
import { ACTIVATION_HOURS, PASSWORD_RESET_MINUTES } from "./config";
import { assertAcceptablePassword, hashPassword } from "./password";
import { clearFailures, registerAttempt } from "./rate-limit";
import { createSecretToken, hashSecretToken } from "./secret-token";
import { revokeUserSessions } from "./sessions";

const PURPOSES = {
  account_activation: { minutes: ACTIVATION_HOURS * 60 },
  password_reset: { minutes: PASSWORD_RESET_MINUTES },
} as const;
type Purpose = keyof typeof PURPOSES;
const purposes = Object.keys(PURPOSES) as Purpose[];

const isUsable = and(
  inArray(oneTimeTokens.purpose, purposes), isNull(oneTimeTokens.usedAt), gt(oneTimeTokens.expiresAt, sql`now()`),
);
const invalidToken = () =>
  new AppError("INVALID_TOKEN", "Bağlantı geçersiz, süresi dolmuş veya daha önce kullanılmış. Yeni bir bağlantı iste.");

const expireOpenLinks = (tx: Transaction, userId: string) =>
  tx.update(oneTimeTokens).set({ expiresAt: sql`now()` }).where(and(eq(oneTimeTokens.userId, userId), isUsable));
/** Bağlantılarla birlikte kod bekleyen girişi de geçersiz kılar; şifre değişince veya hesap kapanınca çağrılır. */
export const expireOpenTokens = (tx: Transaction, userId: string) =>
  tx.update(oneTimeTokens).set({ expiresAt: sql`now()` }).where(and(eq(oneTimeTokens.userId, userId), isNull(oneTimeTokens.usedAt), gt(oneTimeTokens.expiresAt, sql`now()`)));

/** Yeni bağlantı eskisini geçersiz kılar. Belirtecin kendisi yalnızca e-postada bulunur. */
export async function createAccountLink(
  tx: Transaction, userId: string, purpose: Purpose, appUrl: string, minutes: number = PURPOSES[purpose].minutes,
) {
  const token = createSecretToken();
  await expireOpenLinks(tx, userId);
  const [row] = await tx.insert(oneTimeTokens).values({
    userId, purpose, tokenHash: hashSecretToken(token),
    expiresAt: sql`now() + make_interval(mins => ${minutes})`,
  }).returning({ id: oneTimeTokens.id });
  const link = new URL("/sifre-belirle", appUrl);
  link.searchParams.set("token", token);
  return { url: link.toString(), tokenId: row.id };
}

export async function sendAccountLink(
  tx: Transaction, user: { id: string; email: string; fullName: string }, purpose: Purpose, appUrl: string,
) {
  const { url, tokenId } = await createAccountLink(tx, user.id, purpose, appUrl);
  const idempotencyKey = `${purpose}:${tokenId}`;
  if (purpose === "account_activation") {
    await queueTemplateEmail(tx, {
      key: "account_activation", eventId: null, recipient: user.email, idempotencyKey,
      variables: { ad: user.fullName, baglanti: url, saat: String(ACTIVATION_HOURS) },
    });
    return;
  }
  await queueEmail(tx, {
    recipient: user.email, subject: "Şifreni sıfırla", idempotencyKey,
    body: `Yeni şifre belirlemek için bağlantıyı aç. Bağlantı ${PASSWORD_RESET_MINUTES} dakika geçerli ve bir kez kullanılabilir. Bu isteği sen yapmadıysan bir şey yapmana gerek yok.\n\n${url}`,
  });
}

/** İstek sınırı hesabın varlığına bakmadan işler. */
export const registerResetRequest = (db: Database, email: string, ip: string | null) =>
  registerAttempt(db, { kind: "password_reset", email: normalizeEmail(email), ip });

/** Hesap yoksa veya pasifse sessizce biter; çağıran her durumda aynı yanıtı verir. */
export async function sendPasswordReset(db: Database, email: string, appUrl: string) {
  await db.transaction(async (tx) => {
    const [user] = await tx.select({ id: users.id, email: users.email, fullName: users.fullName }).from(users)
      .where(and(sql`lower(${users.email}) = ${normalizeEmail(email)}`, eq(users.status, "active"))).for("update");
    if (!user) return;
    await sendAccountLink(tx, user, "password_reset", appUrl);
    await writeAudit(tx, { action: "auth.password_reset_requested", targetTable: "users", targetId: user.id });
  });
}

export async function isAccountLinkUsable(db: Database, token: string) {
  return (await db.$count(oneTimeTokens, and(eq(oneTimeTokens.tokenHash, hashSecretToken(token)), isUsable))) === 1;
}

/** Bağlantıyla şifre belirler. Otomatik giriş yapmaz ve bütün oturumları kapatır. */
export async function setPasswordWithLink(db: Database, input: { token: string; password: string }) {
  const tokenHash = hashSecretToken(input.token);
  const [candidate] = await db.select({ email: users.email }).from(oneTimeTokens)
    .innerJoin(users, eq(users.id, oneTimeTokens.userId))
    .where(and(eq(oneTimeTokens.tokenHash, tokenHash), isUsable));
  if (!candidate) throw invalidToken();
  // Şifre uygun değilse bağlantı harcanmaz.
  assertAcceptablePassword(input.password, candidate.email);
  const passwordHash = await hashPassword(input.password);

  await db.transaction(async (tx) => {
    // Koşullu güncelleme satırı kilitler: aynı anda gelen ikinci istek `used_at` dolu görür ve satır bulamaz.
    const [used] = await tx.update(oneTimeTokens).set({ usedAt: sql`now()` })
      .where(and(eq(oneTimeTokens.tokenHash, tokenHash), isUsable))
      .returning({ userId: oneTimeTokens.userId, purpose: oneTimeTokens.purpose });
    if (!used?.userId) throw invalidToken();
    const [user] = await tx.update(users).set({ passwordHash, mustChangePassword: false })
      .where(and(eq(users.id, used.userId), eq(users.status, "active")))
      .returning({ id: users.id, email: users.email });
    if (!user) throw invalidToken();

    await expireOpenTokens(tx, user.id);
    await revokeUserSessions(tx, user.id);
    await clearFailures(tx, "login", normalizeEmail(user.email));
    await notifyPasswordChanged(tx, user.email);
    await writeAudit(tx, {
      actorId: user.id, targetTable: "users", targetId: user.id,
      action: used.purpose === "account_activation" ? "auth.account_activated" : "auth.password_reset_completed",
    });
  });
}

export async function notifyPasswordChanged(tx: Transaction, email: string) {
  await queueEmail(tx, {
    recipient: email, subject: "Şifren değiştirildi", idempotencyKey: `password_changed:${crypto.randomUUID()}`,
    body: "Hesabının şifresi değiştirildi. Bunu sen yapmadıysan hemen şifreni sıfırla ve organizatöre haber ver.",
  });
}

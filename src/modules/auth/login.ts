import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { oneTimeTokens, users } from "@/db/schema";
import { normalizeEmail } from "@/lib/email-address";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { LOGIN_CHALLENGE_MINUTES } from "./config";
import { verifyPassword } from "./password";
import { markAttemptSucceeded, registerAttempt } from "./rate-limit";
import { createSecretToken, hashSecretToken } from "./secret-token";
import { createSession, type ClientInfo } from "./sessions";
import { consumeSecondFactor, hasTwoFactor, registerCodeAttempt } from "./two-factor";

/** Yanlış şifre, olmayan hesap, pasif hesap ve etkinleştirilmemiş hesap aynı hatayı alır. */
const invalidCredentials = () => new AppError("INVALID_CREDENTIALS", "E-posta veya şifre hatalı.");

export type LoginResult =
  | { step: "done"; token: string; mustChangePassword: boolean }
  /** Şifre doğru, kod bekleniyor. `challenge` oturum değildir; hiçbir sayfayı açmaz. */
  | { step: "code"; challenge: string };

async function openSession(tx: Transaction, userId: string, mustChangePassword: boolean, client: ClientInfo) {
  const token = await createSession(tx, userId, client);
  await writeAudit(tx, { actorId: userId, action: "auth.login", targetTable: "users", targetId: userId });
  return { step: "done" as const, token, mustChangePassword };
}

export async function logIn(db: Database, input: { email: string; password: string }, client: ClientInfo): Promise<LoginResult> {
  const email = normalizeEmail(input.email);
  const attempt = { kind: "login", email, ip: client.ip } as const;
  const attemptId = await registerAttempt(db, attempt);

  const [user] = await db.select({ id: users.id, passwordHash: users.passwordHash, status: users.status })
    .from(users).where(sql`lower(${users.email}) = ${email}`);
  const passwordMatches = await verifyPassword(user?.passwordHash, input.password);
  if (!user?.passwordHash || !passwordMatches || user.status !== "active") throw invalidCredentials();
  const verifiedHash = user.passwordHash;

  return db.transaction(async (tx) => {
    // Doğrulama sürerken hesap pasifleştirildiyse veya şifre değiştiyse oturum açılmaz.
    const [current] = await tx.select({ mustChangePassword: users.mustChangePassword }).from(users)
      .where(and(eq(users.id, user.id), eq(users.status, "active"), eq(users.passwordHash, verifiedHash)))
      .for("update");
    if (!current) throw invalidCredentials();
    await markAttemptSucceeded(tx, attemptId, attempt);
    // Satır kilitliyken bakılır: iki aşamalı giriş bu sırada açılıyorsa şifreyle oturum açılamaz.
    if (!(await hasTwoFactor(tx, user.id))) return openSession(tx, user.id, current.mustChangePassword, client);
    const challenge = createSecretToken();
    await tx.update(oneTimeTokens).set({ expiresAt: sql`now()` }).where(and(eq(oneTimeTokens.userId, user.id), isOpenChallenge));
    await tx.insert(oneTimeTokens).values({
      userId: user.id, purpose: "login_challenge", tokenHash: hashSecretToken(challenge),
      expiresAt: sql`now() + make_interval(mins => ${LOGIN_CHALLENGE_MINUTES})`,
    });
    return { step: "code", challenge };
  });
}

const isOpenChallenge = and(eq(oneTimeTokens.purpose, "login_challenge"), isNull(oneTimeTokens.usedAt), gt(oneTimeTokens.expiresAt, sql`now()`));
const expiredChallenge = () => new AppError("INVALID_TOKEN", "Giriş süren doldu. Şifrenle yeniden giriş yap.");

async function findChallenge(db: Database | Transaction, challenge: string) {
  const [row] = await db.select({ id: users.id, email: users.email, tokenId: oneTimeTokens.id }).from(oneTimeTokens)
    .innerJoin(users, eq(users.id, oneTimeTokens.userId))
    .where(and(eq(oneTimeTokens.tokenHash, hashSecretToken(challenge)), isOpenChallenge, eq(users.status, "active")));
  return row;
}
export const isChallengeOpen = async (db: Database, challenge: string) => Boolean(await findChallenge(db, challenge));

/** İkinci adım. Yanlış kod girişi harcamaz ama denemeye sayılır; sınır hesaba işlediği için yeni giriş başlatmak onu sıfırlamaz. */
export async function completeLogin(db: Database, input: { challenge: string; code: string }, client: ClientInfo, key: string) {
  const pending = await findChallenge(db, input.challenge);
  if (!pending) throw expiredChallenge();
  const { id: attemptId, attempt } = await registerCodeAttempt(db, pending, client);

  return db.transaction(async (tx) => {
    const [user] = await tx.select({ id: users.id, email: users.email, mustChangePassword: users.mustChangePassword }).from(users)
      .where(and(eq(users.id, pending.id), eq(users.status, "active"))).for("update");
    // Kilit beklenirken şifre değişmiş, hesap kapanmış veya bu giriş tamamlanmış olabilir.
    if (!user || !(await findChallenge(tx, input.challenge))) throw expiredChallenge();
    if (!(await consumeSecondFactor(tx, user, input.code, key))) {
      throw new AppError("INVALID_CREDENTIALS", "Kod hatalı veya daha önce kullanılmış. Uygulamada görünen yeni kodu dene.");
    }
    await tx.update(oneTimeTokens).set({ usedAt: sql`now()` }).where(eq(oneTimeTokens.id, pending.tokenId));
    await markAttemptSucceeded(tx, attemptId, attempt);
    return openSession(tx, user.id, user.mustChangePassword, client);
  });
}

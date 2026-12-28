import { and, eq, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { users } from "@/db/schema";
import { normalizeEmail } from "@/lib/email-address";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { verifyPassword } from "./password";
import { markAttemptSucceeded, registerAttempt } from "./rate-limit";
import { createSession, type ClientInfo } from "./sessions";

/** Yanlış şifre, olmayan hesap, pasif hesap ve etkinleştirilmemiş hesap aynı hatayı alır. */
const invalidCredentials = () => new AppError("INVALID_CREDENTIALS", "E-posta veya şifre hatalı.");

export async function logIn(db: Database, input: { email: string; password: string }, client: ClientInfo) {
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
    const token = await createSession(tx, user.id, client);
    await writeAudit(tx, { actorId: user.id, action: "auth.login", targetTable: "users", targetId: user.id });
    return { token, mustChangePassword: current.mustChangePassword };
  });
}

import { and, eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { users } from "@/db/schema";
import { normalizeEmail } from "@/lib/email-address";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { expireOpenTokens, notifyPasswordChanged } from "./account-links";
import type { Actor } from "./authorization";
import { assertAcceptablePassword, hashPassword, verifyPassword } from "./password";
import { markAttemptSucceeded, registerAttempt } from "./rate-limit";
import { createSession, revokeUserSessions, type ClientInfo } from "./sessions";

/** Bütün oturumları kapatır ve bu cihaz için yeni belirteç döner. */
export async function changePassword(
  db: Database, actor: Actor, input: { currentPassword: string; newPassword: string }, client: ClientInfo,
) {
  const attempt = { kind: "password_change", email: normalizeEmail(actor.email), ip: client.ip } as const;
  const attemptId = await registerAttempt(db, attempt);
  const [user] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, actor.userId));
  const matches = await verifyPassword(user?.passwordHash, input.currentPassword);
  if (!user?.passwordHash || !matches) throw new AppError("INVALID_CREDENTIALS", "Mevcut şifre hatalı.");
  const verifiedHash = user.passwordHash;

  assertAcceptablePassword(input.newPassword, actor.email);
  if (input.newPassword === input.currentPassword) {
    throw new AppError("INVALID_INPUT", "Yeni şifre eskisinden farklı olmalı.");
  }
  const passwordHash = await hashPassword(input.newPassword);

  return db.transaction(async (tx) => {
    const updated = await tx.update(users).set({ passwordHash, mustChangePassword: false })
      .where(and(eq(users.id, actor.userId), eq(users.status, "active"), eq(users.passwordHash, verifiedHash)))
      .returning({ id: users.id });
    if (!updated.length) throw new AppError("CONFLICT", "Şifre bu sırada değişti. Yeniden giriş yap.");
    await markAttemptSucceeded(tx, attemptId, attempt);
    await expireOpenTokens(tx, actor.userId);
    await revokeUserSessions(tx, actor.userId);
    await notifyPasswordChanged(tx, actor.email);
    await writeAudit(tx, {
      actorId: actor.userId, action: "auth.password_changed", targetTable: "users", targetId: actor.userId,
    });
    return createSession(tx, actor.userId, client);
  });
}

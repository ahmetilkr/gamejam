import { sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { users } from "@/db/schema";
import { normalizeEmail } from "@/lib/email-address";
import { writeAudit } from "../audit/audit-log";
import { sendAccountLink } from "../auth/account-links";
import { registerAttempt } from "../auth/rate-limit";

export const registerSignUp = (db: Database, email: string, ip: string | null) => registerAttempt(db, { kind: "signup", email: normalizeEmail(email), ip });

/**
 * Halk oylaması için izleyici hesabı. Hiçbir etkinlikte rolü olmaz ve e-posta doğrulanmadan kullanılamaz.
 * Adres kayıtlıysa hesabın varlığı söylenmez; etkinleşmemişse bağlantı yeniden gönderilir.
 */
export async function signUp(db: Database, input: { fullName: string; email: string }, appUrl: string) {
  const email = normalizeEmail(input.email);
  await db.transaction(async (tx) => {
    const [created] = await tx.insert(users).values({ fullName: input.fullName, email }).onConflictDoNothing().returning();
    const [user] = created ? [created] : await tx.select().from(users).where(sql`lower(${users.email}) = ${email}`).for("update");
    if (!user || user.status !== "active" || user.passwordHash) return;
    await sendAccountLink(tx, user, "account_activation", appUrl);
    if (created) await writeAudit(tx, { action: "user.signed_up", targetTable: "users", targetId: user.id });
  });
}

import { desc } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { emailOutbox } from "@/db/schema";

type Message = Pick<typeof emailOutbox.$inferInsert, "recipient" | "subject" | "body" | "idempotencyKey">;

/** E-posta, onu doğuran işlemle aynı transaction'da kuyruğa yazılır; gönderim sonra yapılır. */
export async function queueEmail(tx: Transaction, message: Message) {
  await tx.insert(emailOutbox).values(message).onConflictDoNothing({ target: emailOutbox.idempotencyKey });
}

/** Yalnızca geliştirme sayfası içindir; iletiler tek kullanımlık bağlantı içerir. */
export const listRecentEmails = (db: Database) =>
  db.select().from(emailOutbox).orderBy(desc(emailOutbox.createdAt)).limit(20);

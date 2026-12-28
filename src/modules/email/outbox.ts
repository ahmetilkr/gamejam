import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { emailOutbox } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, type Actor } from "../auth/authorization";

type Message = Pick<typeof emailOutbox.$inferInsert, "recipient" | "subject" | "body" | "idempotencyKey" | "eventId" | "templateKey">;

/** E-posta, onu doğuran işlemle aynı transaction'da kuyruğa yazılır; gönderim sonra yapılır. */
export async function queueEmail(tx: Transaction, message: Message) {
  await tx.insert(emailOutbox).values(message).onConflictDoNothing({ target: emailOutbox.idempotencyKey });
}

/** Yalnızca geliştirme sayfası içindir; iletiler tek kullanımlık bağlantı içerir. */
export const listRecentEmails = (db: Database) =>
  db.select().from(emailOutbox).orderBy(desc(emailOutbox.createdAt)).limit(30);

export const EMAILS_PER_PAGE = 30;
/** Gönderim durumu ekranı. Gövde seçilmez; içinde kişiye özel bağlantı bulunur. */
export async function listEventEmails(db: Database, actor: Actor, eventId: string, query: { status?: (typeof emailOutbox.$inferSelect)["status"]; page: number }) {
  authorize(actor, "event.manage", { eventId });
  const where = and(eq(emailOutbox.eventId, eventId), query.status && eq(emailOutbox.status, query.status));
  const total = await db.$count(emailOutbox, where);
  const pageCount = Math.max(1, Math.ceil(total / EMAILS_PER_PAGE));
  const page = Math.min(Math.max(1, query.page), pageCount);
  const rows = await db.select({
    id: emailOutbox.id, recipient: emailOutbox.recipient, subject: emailOutbox.subject, status: emailOutbox.status, attempts: emailOutbox.attempts,
    lastError: emailOutbox.lastError, sentAt: emailOutbox.sentAt, createdAt: emailOutbox.createdAt, nextAttemptAt: emailOutbox.nextAttemptAt,
  }).from(emailOutbox).where(where).orderBy(desc(emailOutbox.createdAt)).limit(EMAILS_PER_PAGE).offset((page - 1) * EMAILS_PER_PAGE);
  return { rows, total, page, pageCount };
}

/** Denemeleri tükenen iletileri yeniden kuyruğa alır (05.9). */
export async function retryFailedEmails(db: Database, actor: Actor, eventId: string, emailId: string | null) {
  authorize(actor, "event.manage", { eventId });
  return db.transaction(async (tx) => {
    const rows = await tx.update(emailOutbox).set({ status: "pending", attempts: 0, nextAttemptAt: sql`now()` })
      .where(and(eq(emailOutbox.eventId, eventId), inArray(emailOutbox.status, ["failed"]), emailId ? eq(emailOutbox.id, emailId) : undefined))
      .returning({ id: emailOutbox.id });
    if (!rows.length) throw new AppError("CONFLICT", "Yeniden gönderilecek başarısız ileti yok.");
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "email.retried", targetTable: "email_outbox", targetId: emailId, changes: { count: rows.length } });
    return rows.length;
  });
}

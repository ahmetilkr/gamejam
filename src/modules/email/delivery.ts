import { and, eq, lte, or, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { emailOutbox } from "@/db/schema";
import type { EmailSender } from "./sender";

export const MAX_EMAIL_ATTEMPTS = 6;
const LEASE_MINUTES = 5;
/** 1, 2, 4, 8, 16 dakika sonra yeniden denenir. */
const retryDelayMinutes = (attempts: number) => 2 ** (attempts - 1);

/** Sunucu yanıtında adres veya bağlantı bulunabilir; kayda yalnızca kısa ve arındırılmış hali girer. */
const describeError = (error: unknown) => {
  const { code, responseCode, message } = error as { code?: string; responseCode?: number; message?: string };
  return [code, responseCode, message].filter(Boolean).join(" ").replace(/\S+@\S+/g, "[adres]").replace(/https?:\/\/\S+/g, "[bağlantı]").slice(0, 200) || "Bilinmeyen hata";
};

/**
 * Sıradaki iletiyi alıp gönderir. Satır kısa bir transaction'da ayrılır, gönderim dışında yapılır; böylece yavaş
 * e-posta sunucusu veritabanını kilitlemez. Süreç yarıda kesilirse ileti 5 dakika sonra yeniden sıraya girer.
 */
export async function deliverNextEmail(db: Database, sender: EmailSender, filter: { eventId?: string } = {}) {
  const [email] = await db.update(emailOutbox).set({
    status: "sending", attempts: sql`${emailOutbox.attempts} + 1`, nextAttemptAt: sql`now() + make_interval(mins => ${LEASE_MINUTES})`,
  }).where(eq(emailOutbox.id, db.select({ id: emailOutbox.id }).from(emailOutbox).where(and(
    or(eq(emailOutbox.status, "pending"), eq(emailOutbox.status, "sending")), lte(emailOutbox.nextAttemptAt, sql`now()`),
    filter.eventId ? eq(emailOutbox.eventId, filter.eventId) : undefined,
  )).orderBy(emailOutbox.nextAttemptAt).limit(1).for("update", { skipLocked: true }))).returning();
  if (!email) return null;
  try {
    await sender.send(email);
    await db.update(emailOutbox).set({ status: "sent", sentAt: sql`now()`, lastError: null }).where(eq(emailOutbox.id, email.id));
    return "sent" as const;
  } catch (error) {
    const isFinal = email.attempts >= MAX_EMAIL_ATTEMPTS;
    await db.update(emailOutbox).set({
      status: isFinal ? "failed" : "pending", lastError: describeError(error),
      nextAttemptAt: sql`now() + make_interval(mins => ${retryDelayMinutes(email.attempts)})`,
    }).where(eq(emailOutbox.id, email.id));
    return isFinal ? "failed" as const : "retry" as const;
  }
}

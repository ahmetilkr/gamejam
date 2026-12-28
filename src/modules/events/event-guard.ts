import { eq } from "drizzle-orm";
import type { Transaction } from "@/db/client";
import { events } from "@/db/schema";
import { AppError } from "@/lib/errors";

/**
 * Etkinliğe bağlı her yazma işleminden önce çağrılır. Arşivlenmiş etkinlik değiştirilemez; satır paylaşımlı
 * kilitlendiği için işlem sürerken arşivlenemez de (18.12, 21.20).
 */
export async function lockEditableEvent(tx: Transaction, eventId: string) {
  const [event] = await tx.select().from(events).where(eq(events.id, eventId)).for("share");
  if (!event) throw new AppError("NOT_FOUND", "Etkinlik bulunamadı.");
  if (event.status === "archived") throw new AppError("ARCHIVED", "Arşivlenmiş etkinlik değiştirilemez.");
  return event;
}

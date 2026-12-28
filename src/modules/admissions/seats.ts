import { and, eq } from "drizzle-orm";
import type { Transaction } from "@/db/client";
import { eventQuotas, type eventSettings } from "@/db/schema";
import { AppError } from "@/lib/errors";

type Category = (typeof eventQuotas.$inferSelect)["category"];
type QuotaPolicy = Pick<typeof eventSettings.$inferSelect, "quotaHeldOn">;
export type AdmissionStep = QuotaPolicy["quotaHeldOn"];

/** Varsayım (b): kontenjan davette mi, kabulde mi dolar. Kararın verildiği tek yer burasıdır. */
export const takesSeatAt = (step: AdmissionStep, settings: QuotaPolicy) => settings.quotaHeldOn === step;

/** Kota satırını transaction bitene kadar kilitler; eş zamanlı ikinci işlem burada bekler. */
async function lockQuota(tx: Transaction, eventId: string, category: Category) {
  const [quota] = await tx.select().from(eventQuotas)
    .where(and(eq(eventQuotas.eventId, eventId), eq(eventQuotas.category, category)))
    .for("update");
  if (!quota) throw new AppError("NOT_FOUND", "Bu kategori için kontenjan tanımlı değil.");
  return quota;
}

export async function reserveSeat(tx: Transaction, eventId: string, category: Category) {
  const quota = await lockQuota(tx, eventId, category);
  if (quota.filled >= quota.capacity) throw new AppError("QUOTA_FULL", "Kontenjan dolu.");
  await tx.update(eventQuotas).set({ filled: quota.filled + 1 }).where(eq(eventQuotas.id, quota.id));
}

export async function releaseSeat(tx: Transaction, eventId: string, category: Category) {
  const quota = await lockQuota(tx, eventId, category);
  if (quota.filled === 0) throw new AppError("QUOTA_EMPTY", "Boşaltılacak yer yok.");
  await tx.update(eventQuotas).set({ filled: quota.filled - 1 }).where(eq(eventQuotas.id, quota.id));
}

import { asc, eq, inArray } from "drizzle-orm";
import type { Database } from "@/db/client";
import { applicationScores, selectionCriteria } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";

export type CriterionInput = { id: string | null; name: string; minScore: number; maxScore: number; weight: number };

/** Seçim ve jüri kriterlerinde ortak kural: ağırlıkların toplamı 100 olmalıdır (26.15). */
export function assertCriteriaValid(criteria: CriterionInput[]) {
  if (new Set(criteria.map((c) => c.name.toLocaleLowerCase("tr"))).size !== criteria.length) throw new AppError("INVALID_INPUT", "Aynı adda iki kriter olamaz.");
  for (const c of criteria) {
    if (!(c.maxScore > c.minScore)) throw new AppError("INVALID_INPUT", `"${c.name}" için en yüksek puan en düşük puandan büyük olmalı.`);
    if (!(c.weight > 0 && c.weight <= 100)) throw new AppError("INVALID_INPUT", `"${c.name}" ağırlığı 0'dan büyük, en fazla 100 olmalı.`);
  }
  const total = criteria.reduce((sum, c) => sum + Math.round(c.weight * 100), 0);
  if (criteria.length && total !== 10000) throw new AppError("INVALID_INPUT", `Ağırlıkların toplamı 100 olmalı. Şu an ${total / 100}.`);
}

/** Puan verildikten sonra yalnızca ad ve ağırlık değişir; aralık değişse eski puanlar anlamını yitirirdi. */
export function assertChangeKeepsScores(
  existing: { id: string; name: string; minScore: string; maxScore: string }[], next: CriterionInput[], scoredIds: Set<string>,
) {
  if (next.some((c) => c.id && !existing.some((e) => e.id === c.id))) throw new AppError("NOT_FOUND", "Kriter bulunamadı. Sayfayı yenile.");
  for (const e of existing.filter((c) => scoredIds.has(c.id))) {
    const change = next.find((c) => c.id === e.id);
    if (!change) throw new AppError("CONFLICT", `"${e.name}" kriterine puan verilmiş, silinemez.`);
    if (change.minScore !== Number(e.minScore) || change.maxScore !== Number(e.maxScore)) throw new AppError("CONFLICT", `"${e.name}" kriterine puan verilmiş, puan aralığı değişemez.`);
  }
}

export const listSelectionCriteria = (db: Database, eventId: string) =>
  db.select().from(selectionCriteria).where(eq(selectionCriteria.eventId, eventId)).orderBy(asc(selectionCriteria.createdAt), asc(selectionCriteria.name));

export async function saveSelectionCriteria(db: Database, actor: Actor, eventId: string, criteria: CriterionInput[]) {
  authorize(actor, "event.manage", { eventId });
  assertCriteriaValid(criteria);
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const existing = await tx.select().from(selectionCriteria).where(eq(selectionCriteria.eventId, eventId)).for("update");
    const ids = existing.map((e) => e.id);
    const scored = ids.length ? await tx.selectDistinct({ id: applicationScores.criterionId }).from(applicationScores).where(inArray(applicationScores.criterionId, ids)) : [];
    assertChangeKeepsScores(existing, criteria, new Set(scored.map((s) => s.id)));
    if (scored.length && criteria.some((c) => !c.id)) throw new AppError("CONFLICT", "Puanlama başladıktan sonra kriter eklenemez.");
    const removed = ids.filter((id) => !criteria.some((c) => c.id === id));
    if (removed.length) await tx.delete(selectionCriteria).where(inArray(selectionCriteria.id, removed));
    for (const { id, ...c } of criteria) {
      const values = { name: c.name, minScore: String(c.minScore), maxScore: String(c.maxScore), weight: String(c.weight) };
      if (id) await tx.update(selectionCriteria).set(values).where(eq(selectionCriteria.id, id));
      else await tx.insert(selectionCriteria).values({ eventId, ...values });
    }
    await writeAudit(tx, {
      actorId: actor.userId, eventId, action: "event.selection_criteria_updated", targetTable: "selection_criteria",
      changes: { weights: criteria.map((c) => `${c.name}: ${c.weight}`) },
    });
  });
}

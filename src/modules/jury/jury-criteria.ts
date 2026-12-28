import { asc, eq, inArray } from "drizzle-orm";
import type { Database } from "@/db/client";
import { eventResults, juryCriteria, juryScores } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { assertChangeKeepsScores, assertCriteriaValid, type CriterionInput } from "../applications/criteria";
import { writeAudit } from "../audit/audit-log";
import { authorize, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";

export const listJuryCriteria = (db: Database, eventId: string) => db.select().from(juryCriteria).where(eq(juryCriteria.eventId, eventId)).orderBy(asc(juryCriteria.createdAt), asc(juryCriteria.name));

export async function saveJuryCriteria(db: Database, actor: Actor, eventId: string, criteria: CriterionInput[]) {
  authorize(actor, "competition.manage", { eventId });
  assertCriteriaValid(criteria);
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    if (await tx.$count(eventResults, eq(eventResults.eventId, eventId))) throw new AppError("CONFLICT", "Sonuçlar hesaplandı. Kriter değiştirmek için önce sonuçları geri al.");
    const existing = await tx.select().from(juryCriteria).where(eq(juryCriteria.eventId, eventId)).for("update");
    const ids = existing.map((e) => e.id);
    const scored = ids.length ? await tx.selectDistinct({ id: juryScores.criterionId }).from(juryScores).where(inArray(juryScores.criterionId, ids)) : [];
    assertChangeKeepsScores(existing, criteria, new Set(scored.map((s) => s.id)));
    if (scored.length && criteria.some((c) => !c.id)) throw new AppError("CONFLICT", "Puanlama başladıktan sonra kriter eklenemez.");
    const removed = ids.filter((id) => !criteria.some((c) => c.id === id));
    if (removed.length) await tx.delete(juryCriteria).where(inArray(juryCriteria.id, removed));
    for (const { id, ...c } of criteria) {
      const values = { name: c.name, minScore: String(c.minScore), maxScore: String(c.maxScore), weight: String(c.weight) };
      if (id) await tx.update(juryCriteria).set(values).where(eq(juryCriteria.id, id));
      else await tx.insert(juryCriteria).values({ eventId, ...values });
    }
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "event.jury_criteria_updated", targetTable: "jury_criteria", changes: { weights: criteria.map((c) => `${c.name}: ${c.weight}`) } });
  });
}

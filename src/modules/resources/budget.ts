import { and, asc, eq, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { budgetCategories, budgetEntries, mealPlans, mealType } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";

export type Direction = "income" | "expense";
export type MealType = (typeof mealType.enumValues)[number];
type EntryInput = { direction: Direction; category: string; description: string; plannedAmount: string; actualAmount: string | null; entryDate: string };

export async function saveBudgetEntry(db: Database, actor: Actor, eventId: string, entryId: string | null, input: EntryInput) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const { direction, category, ...values } = input;
    const known = await tx.select().from(budgetCategories).where(and(eq(budgetCategories.eventId, eventId), eq(budgetCategories.direction, direction)));
    let target = known.find((c) => c.name.toLocaleLowerCase("tr") === category.toLocaleLowerCase("tr"));
    target ??= (await tx.insert(budgetCategories).values({ eventId, name: category, direction }).returning())[0];
    let id = entryId;
    if (id) {
      const [found] = await tx.select({ id: budgetEntries.id }).from(budgetEntries).innerJoin(budgetCategories, eq(budgetCategories.id, budgetEntries.categoryId)).where(and(eq(budgetEntries.id, id), eq(budgetCategories.eventId, eventId)));
      if (!found) throw new AppError("NOT_FOUND", "Bütçe kaydı bulunamadı.");
      await tx.update(budgetEntries).set({ ...values, categoryId: target.id }).where(eq(budgetEntries.id, id));
    } else {
      [{ id }] = await tx.insert(budgetEntries).values({ ...values, categoryId: target.id }).returning({ id: budgetEntries.id });
    }
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "budget_entry.saved", targetTable: "budget_entries", targetId: id, changes: { direction, category, planned: input.plannedAmount, actual: input.actualAmount } });
  });
}
export async function deleteBudgetEntry(db: Database, actor: Actor, eventId: string, entryId: string) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [found] = await tx.select({ entry: budgetEntries }).from(budgetEntries).innerJoin(budgetCategories, eq(budgetCategories.id, budgetEntries.categoryId)).where(and(eq(budgetEntries.id, entryId), eq(budgetCategories.eventId, eventId)));
    if (!found) throw new AppError("NOT_FOUND", "Bütçe kaydı bulunamadı.");
    await tx.delete(budgetEntries).where(eq(budgetEntries.id, entryId));
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "budget_entry.deleted", targetTable: "budget_entries", targetId: entryId, changes: { description: found.entry.description, planned: found.entry.plannedAmount, actual: found.entry.actualAmount } });
  });
}

/** Aynı günün aynı öğünü tek kayıttır; yeniden kaydedilirse güncellenir. */
export async function saveMeal(db: Database, actor: Actor, eventId: string, input: { mealDate: string; meal: MealType; headcount: number; cost: string }) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [saved] = await tx.insert(mealPlans).values({ eventId, ...input }).onConflictDoUpdate({ target: [mealPlans.eventId, mealPlans.mealDate, mealPlans.meal], set: { headcount: input.headcount, cost: input.cost } }).returning();
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "meal.saved", targetTable: "meal_plans", targetId: saved.id, changes: { ...input } });
  });
}
export async function deleteMeal(db: Database, actor: Actor, eventId: string, mealId: string) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [deleted] = await tx.delete(mealPlans).where(and(eq(mealPlans.id, mealId), eq(mealPlans.eventId, eventId))).returning();
    if (!deleted) throw new AppError("NOT_FOUND", "İkram kaydı bulunamadı.");
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "meal.deleted", targetTable: "meal_plans", targetId: mealId });
  });
}

/**
 * Maliyet raporu (17.11). Eğitmen ücreti, sponsorun nakdi desteği ve ikram kendi kayıtlarından toplanır, bütçeye
 * ayrıca yazılmaz; böylece iki kez sayılmaz (17.5). Ayni destek paraya katılmaz, ayrı gösterilir.
 */
export async function getBudget(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "event.manage", { eventId });
  const [entries, meals, { rows: [totals] }] = await Promise.all([
    db.select({ id: budgetEntries.id, direction: budgetCategories.direction, category: budgetCategories.name, description: budgetEntries.description, plannedAmount: budgetEntries.plannedAmount, actualAmount: budgetEntries.actualAmount, entryDate: budgetEntries.entryDate })
      .from(budgetEntries).innerJoin(budgetCategories, eq(budgetCategories.id, budgetEntries.categoryId)).where(eq(budgetCategories.eventId, eventId)).orderBy(asc(budgetCategories.direction), asc(budgetCategories.name), asc(budgetEntries.entryDate)),
    db.select().from(mealPlans).where(eq(mealPlans.eventId, eventId)).orderBy(asc(mealPlans.mealDate), asc(mealPlans.meal)),
    db.execute<{ earned: string; paid: string; cash: string; inKind: string }>(sql`
      with e as (select e.status, e.amount + coalesce((select sum(a.amount_delta) from earning_adjustments a where a.earning_id = e.id), 0) as total
        from earnings e join work_logs w on w.id = e.work_log_id join training_sessions s on s.id = w.session_id where s.event_id = ${eventId}),
      s as (select p.kind, p.value from sponsor_supports p join sponsors o on o.id = p.sponsor_id where o.event_id = ${eventId})
      select (select coalesce(sum(total), 0) from e) as earned, (select coalesce(sum(total), 0) from e where status = 'paid') as paid,
        (select coalesce(sum(value), 0) from s where kind = 'cash') as cash, (select coalesce(sum(value), 0) from s where kind = 'in_kind') as "inKind"`),
  ]);
  const toKurus = (value: string | null) => Math.round(Number(value ?? 0) * 100);
  type Line = { direction: Direction; label: string; planned: number; actual: number };
  const lines: Line[] = [];
  const add = (direction: Direction, label: string, planned: number, actual: number) => {
    const line = lines.find((l) => l.direction === direction && l.label === label);
    if (line) { line.planned += planned; line.actual += actual; } else lines.push({ direction, label, planned, actual });
  };
  const automatic = (direction: Direction, label: string, amount: number) => { if (amount) add(direction, label, amount, amount); };
  automatic("income", "Sponsor desteği (nakdi)", toKurus(totals.cash));
  automatic("expense", "Eğitmen ücretleri", toKurus(totals.earned));
  automatic("expense", "Yemek ve ikram", meals.reduce((sum, m) => sum + toKurus(m.cost), 0));
  for (const e of entries) add(e.direction, e.category, toKurus(e.plannedAmount), toKurus(e.actualAmount));
  const total = (direction: Direction, key: "planned" | "actual") => lines.filter((l) => l.direction === direction).reduce((sum, l) => sum + l[key], 0) / 100;
  return {
    entries, meals, lines: lines.map((l) => ({ ...l, planned: l.planned / 100, actual: l.actual / 100 })), paidToInstructors: Number(totals.paid), inKind: Number(totals.inKind),
    income: { planned: total("income", "planned"), actual: total("income", "actual") }, expense: { planned: total("expense", "planned"), actual: total("expense", "actual") },
  };
}

import { and, asc, desc, eq, isNull, lte, or, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { earningAdjustments, earnings, payRates, trainings, trainingSessions, trainingStaff, users, workLogs } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, can, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";
import { notifyUsers } from "../notifications/notify";
import { findSession } from "../trainings/training-access";
import { calculateEarningAmount } from "./earning-amount";

type StaffRole = (typeof trainingStaff.$inferSelect)["role"];
type RateInput = { userId: string; role: StaffRole; trainingId: string | null; unit: (typeof payRates.$inferSelect)["unit"]; unitRate: string; validFrom: Date };

/** Yeni tarife eskisini silmez; geçerlilik tarihiyle yanına eklenir. Aynı tarihli kayıt düzeltilir. */
export async function savePayRate(db: Database, actor: Actor, eventId: string, input: RateInput) {
  authorize(actor, "payroll.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const assigned = await tx.select({ id: trainingStaff.id }).from(trainingStaff).innerJoin(trainings, eq(trainings.id, trainingStaff.trainingId))
      .where(and(eq(trainings.eventId, eventId), eq(trainingStaff.userId, input.userId), eq(trainingStaff.role, input.role), input.trainingId ? eq(trainings.id, input.trainingId) : undefined)).limit(1);
    if (!assigned.length) throw new AppError("INVALID_INPUT", "Kişi bu görevle bir eğitime atanmamış.");
    const [rate] = await tx.insert(payRates).values({ eventId, ...input }).onConflictDoUpdate({
      target: [payRates.eventId, payRates.userId, payRates.role, payRates.trainingId, payRates.validFrom], set: { unit: input.unit, unitRate: input.unitRate },
    }).returning();
    await writeAudit(tx, {
      actorId: actor.userId, eventId, action: "pay_rate.saved", targetTable: "pay_rates", targetId: rate.id, changes: { unit: rate.unit, unitRate: rate.unitRate, validFrom: rate.validFrom.toISOString() },
    });
  });
}

/** Eğitime özel tarife kişinin genel tarifesinden önce gelir; oturum günü geçerli olan alınır. */
async function findRate(tx: Transaction, input: { eventId: string; userId: string; role: StaffRole; trainingId: string; at: Date }) {
  const [rate] = await tx.select().from(payRates).where(and(
    eq(payRates.eventId, input.eventId), eq(payRates.userId, input.userId), eq(payRates.role, input.role), lte(payRates.validFrom, input.at),
    or(eq(payRates.trainingId, input.trainingId), isNull(payRates.trainingId)),
  )).orderBy(sql`${payRates.trainingId} is null`, desc(payRates.validFrom)).limit(1);
  return rate;
}

async function loadAssignment(tx: Transaction, sessionId: string, userId: string) {
  const session = await findSession(tx, sessionId);
  const [staff] = await tx.select().from(trainingStaff).where(and(eq(trainingStaff.trainingId, session.trainingId), eq(trainingStaff.userId, userId)));
  if (!staff) throw new AppError("NOT_FOUND", "Kişi bu eğitimin ekibinde değil.");
  if (session.cancelledAt || session.startsAt > new Date()) throw new AppError("CLOSED", "Süre, oturum başladıktan sonra girilir.");
  return { session, role: staff.role };
}

/** Eğitmen kendi gerçekleşen süresini bildirir; onaydan sonra değiştiremez (07.5). */
export async function reportMinutes(db: Database, actor: Actor, sessionId: string, actualMinutes: number) {
  const { eventId } = await findSession(db, sessionId);
  authorize(actor, "training.teach", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const { session } = await loadAssignment(tx, sessionId, actor.userId);
    const [log] = await tx.insert(workLogs).values({ sessionId, userId: actor.userId, plannedMinutes: session.plannedMinutes, actualMinutes })
      .onConflictDoUpdate({ target: [workLogs.sessionId, workLogs.userId], set: { actualMinutes }, setWhere: isNull(workLogs.approvedAt) }).returning();
    if (!log) throw new AppError("CONFLICT", "Süren onaylandı. Değişiklik için organizatöre yaz.");
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "work_log.reported", targetTable: "work_logs", targetId: log.id, changes: { actualMinutes } });
  });
}

/** Süreyi onaylar ve o günkü tarifeyi kopyalayarak hakedişi oluşturur (07.6, 07.7, 07.12). */
export async function approveMinutes(db: Database, actor: Actor, input: { sessionId: string; userId: string; minutes: number }) {
  const { eventId } = await findSession(db, input.sessionId);
  authorize(actor, "payroll.manage", { eventId });
  if (input.userId === actor.userId && !actor.isSystemAdmin) throw new AppError("FORBIDDEN", "Kendi süreni onaylayamazsın. Başka bir organizatör onaylamalı.");
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const { session, role } = await loadAssignment(tx, input.sessionId, input.userId);
    const rate = await findRate(tx, { eventId, userId: input.userId, role, trainingId: session.trainingId, at: session.startsAt });
    if (!rate) throw new AppError("NOT_FOUND", "Oturum günü için tarife yok. Önce tarife ekle.");
    const approval = { actualMinutes: input.minutes, approvedBy: actor.userId, approvedAt: sql`now()` };
    const [log] = await tx.insert(workLogs).values({ sessionId: session.id, userId: input.userId, plannedMinutes: session.plannedMinutes, ...approval })
      .onConflictDoUpdate({ target: [workLogs.sessionId, workLogs.userId], set: approval, setWhere: isNull(workLogs.approvedAt) }).returning();
    if (!log) throw new AppError("CONFLICT", "Bu süre zaten onaylandı.");
    const terms = { unit: rate.unit, unitRate: rate.unitRate, approvedMinutes: input.minutes };
    const [earning] = await tx.insert(earnings).values({ workLogId: log.id, ...terms, amount: calculateEarningAmount(terms) }).returning();
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "work_log.approved", targetTable: "earnings", targetId: earning.id, changes: { ...terms, amount: earning.amount } });
  });
}

async function lockEarning(tx: Transaction, actor: Actor, earningId: string) {
  const [row] = await tx.select({ earning: earnings, eventId: trainingSessions.eventId, userId: workLogs.userId }).from(earnings)
    .innerJoin(workLogs, eq(workLogs.id, earnings.workLogId)).innerJoin(trainingSessions, eq(trainingSessions.id, workLogs.sessionId))
    .where(eq(earnings.id, earningId)).for("update", { of: earnings });
  if (!row || !can(actor, "payroll.manage", { eventId: row.eventId })) throw new AppError("NOT_FOUND", "Hakediş bulunamadı.");
  if (row.userId === actor.userId && !actor.isSystemAdmin) throw new AppError("FORBIDDEN", "Kendi hakedişinde işlem yapamazsın.");
  await lockEditableEvent(tx, row.eventId);
  return row;
}

/** Ödeme bekliyor → onaylandı → ödendi. Adım atlanmaz ve geri alınmaz (07.10, 07.11). */
export async function advanceEarning(db: Database, actor: Actor, earningId: string, input: { to: "approved" } | { to: "paid"; paidAt: Date; note: string | null }) {
  await db.transaction(async (tx) => {
    const { earning, eventId, userId } = await lockEarning(tx, actor, earningId);
    if (earning.status !== (input.to === "approved" ? "pending" : "approved")) throw new AppError("CONFLICT", "Hakedişin durumu değişmiş. Sayfayı yenile.");
    if (input.to === "paid" && input.paidAt > new Date()) throw new AppError("INVALID_INPUT", "Ödeme tarihi gelecekte olamaz.");
    await tx.update(earnings).set(input.to === "paid" ? { status: "paid", paidAt: input.paidAt, note: input.note } : { status: "approved" }).where(eq(earnings.id, earningId));
    await writeAudit(tx, { actorId: actor.userId, eventId, action: `earning.${input.to}`, targetTable: "earnings", targetId: earningId });
    if (input.to === "paid") {
      await notifyUsers(tx, [userId], { type: "earning", eventId, title: "Ödemen yapıldı", body: "Ayrıntıları hakediş sayfanda görebilirsin.", href: `/etkinlikler/${eventId}/hakedis`, key: `earning.paid:${earningId}` });
    }
  });
}

const toCents = (value: string) => Math.round(Number(value) * 100);
/** Hakediş satırı değişmez; fark, gerekçesiyle ayrı kayıt olur (07.13). Tutar onaydaki tarifeyle hesaplanır. */
export async function adjustEarning(db: Database, actor: Actor, earningId: string, input: { minutes: number; reason: string }) {
  await db.transaction(async (tx) => {
    const { earning, eventId } = await lockEarning(tx, actor, earningId);
    const [sum] = await tx.select({
      minutes: sql<number>`coalesce(sum(${earningAdjustments.minutesDelta}), 0)::int`, amount: sql<string>`coalesce(sum(${earningAdjustments.amountDelta}), 0)::text`,
    }).from(earningAdjustments).where(eq(earningAdjustments.earningId, earningId));
    const minutesDelta = input.minutes - (earning.approvedMinutes + sum.minutes);
    if (minutesDelta === 0) throw new AppError("INVALID_INPUT", "Yeni süre şimdikiyle aynı.");
    const target = calculateEarningAmount({ unit: earning.unit, unitRate: earning.unitRate, approvedMinutes: input.minutes });
    const amountDelta = ((toCents(target) - toCents(earning.amount) - toCents(sum.amount)) / 100).toFixed(2);
    const [adjustment] = await tx.insert(earningAdjustments).values({ earningId, minutesDelta, amountDelta, reason: input.reason, createdBy: actor.userId }).returning();
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "earning.adjusted", targetTable: "earning_adjustments", targetId: adjustment.id, changes: { earningId, minutesDelta, amountDelta, reason: input.reason } });
  });
}

const minutesDelta = sql<number>`coalesce((select sum(a.minutes_delta) from earning_adjustments a where a.earning_id = ${earnings.id}), 0)::int`;
const amountDelta = sql`coalesce((select sum(a.amount_delta) from earning_adjustments a where a.earning_id = ${earnings.id}), 0)`;

/** Organizatör herkesi, eğitmen yalnızca kendini görür (07.14). */
export async function getPayroll(db: Database, actor: Actor, eventId: string) {
  const manages = can(actor, "payroll.manage", { eventId });
  if (!manages) authorize(actor, "training.teach", { eventId });
  const onlyOwn = manages ? undefined : eq(trainingStaff.userId, actor.userId);
  const entries = await db.select({
    sessionId: trainingSessions.id, startsAt: trainingSessions.startsAt, plannedMinutes: trainingSessions.plannedMinutes, title: trainings.title, trainingId: trainings.id,
    userId: users.id, fullName: users.fullName, role: trainingStaff.role, reportedMinutes: workLogs.actualMinutes, approvedAt: workLogs.approvedAt,
    earningId: earnings.id, status: earnings.status, unit: earnings.unit, unitRate: earnings.unitRate, paidAt: earnings.paidAt, note: earnings.note,
    minutes: sql<number | null>`${earnings.approvedMinutes} + ${minutesDelta}`, amount: sql<string | null>`(${earnings.amount} + ${amountDelta})::text`,
    adjustments: sql<{ minutes: number; amount: string; reason: string; at: string }[]>`coalesce((select json_agg(json_build_object(
      'minutes', a.minutes_delta, 'amount', a.amount_delta::text, 'reason', a.reason, 'at', a.created_at) order by a.created_at) from earning_adjustments a where a.earning_id = ${earnings.id}), '[]')`,
  }).from(trainingSessions).innerJoin(trainings, eq(trainings.id, trainingSessions.trainingId)).innerJoin(trainingStaff, eq(trainingStaff.trainingId, trainings.id))
    .innerJoin(users, eq(users.id, trainingStaff.userId)).leftJoin(workLogs, and(eq(workLogs.sessionId, trainingSessions.id), eq(workLogs.userId, users.id)))
    .leftJoin(earnings, eq(earnings.workLogId, workLogs.id))
    .where(and(eq(trainingSessions.eventId, eventId), isNull(trainingSessions.cancelledAt), onlyOwn)).orderBy(asc(trainingSessions.startsAt), asc(users.fullName));
  const rates = await db.select({ rate: payRates, fullName: users.fullName, training: trainings.title }).from(payRates).innerJoin(users, eq(users.id, payRates.userId))
    .leftJoin(trainings, eq(trainings.id, payRates.trainingId)).where(and(eq(payRates.eventId, eventId), manages ? undefined : eq(payRates.userId, actor.userId)))
    .orderBy(asc(users.fullName), asc(payRates.role), desc(payRates.validFrom));

  const people = new Map<string, { userId: string; fullName: string; minutes: number; cents: number; paidCents: number }>();
  for (const e of entries) {
    if (e.amount === null) continue;
    const person = people.get(e.userId) ?? { userId: e.userId, fullName: e.fullName, minutes: 0, cents: 0, paidCents: 0 };
    person.minutes += e.minutes ?? 0;
    person.cents += toCents(e.amount);
    if (e.status === "paid") person.paidCents += toCents(e.amount);
    people.set(e.userId, person);
  }
  const totals = [...people.values()].map(({ cents, paidCents, ...p }) => ({ ...p, amount: cents / 100, paid: paidCents / 100 }));
  return { manages, entries, rates, totals, totalCost: totals.reduce((sum, t) => sum + Math.round(t.amount * 100), 0) / 100 };
}

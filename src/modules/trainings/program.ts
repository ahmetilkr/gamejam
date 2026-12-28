import { and, asc, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import {
  attendanceRecords, eventRoles, events, payRates, trainingFeedback, trainingMaterials, trainingQuestions, trainings, trainingSessions, trainingStaff, users, workLogs,
} from "@/db/schema";
import { AppError } from "@/lib/errors";
import { formatDateTime } from "@/lib/labels";
import { writeAudit } from "../audit/audit-log";
import { authorize, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";
import { enqueueJob } from "../jobs/queue";
import { notifyUsers, usersWithRoles } from "../notifications/notify";
import { findSession, findTraining } from "./training-access";

export type StaffRole = (typeof trainingStaff.$inferSelect)["role"];
const DAY = 86_400_000;

/** Etkinlikte rolü olan herkes programı görür. */
export async function listSessions(db: Database, actor: Actor, eventId: string, range?: { from: Date; to: Date }) {
  authorize(actor, "event.view", { eventId });
  return db.select({
    id: trainingSessions.id, trainingId: trainings.id, title: trainings.title, startsAt: trainingSessions.startsAt, plannedMinutes: trainingSessions.plannedMinutes,
    location: trainingSessions.location, cancelledAt: trainingSessions.cancelledAt,
    staff: sql<string[]>`array(select u.full_name from training_staff ts join users u on u.id = ts.user_id where ts.training_id = ${trainings.id} order by ts.role, u.full_name)`,
  }).from(trainingSessions).innerJoin(trainings, eq(trainings.id, trainingSessions.trainingId))
    .where(and(eq(trainingSessions.eventId, eventId), range && gte(trainingSessions.startsAt, range.from), range && lt(trainingSessions.startsAt, range.to)))
    .orderBy(asc(trainingSessions.startsAt));
}

export async function listTrainings(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "event.view", { eventId });
  return db.select({
    id: trainings.id, title: trainings.title, description: trainings.description,
    sessionCount: sql<number>`(select count(*)::int from training_sessions ts where ts.training_id = ${trainings.id} and ts.cancelled_at is null)`,
    materialCount: sql<number>`(select count(*)::int from training_materials m where m.training_id = ${trainings.id})`,
    staff: sql<string[]>`array(select u.full_name from training_staff ts join users u on u.id = ts.user_id where ts.training_id = ${trainings.id} order by ts.role, u.full_name)`,
  }).from(trainings).innerJoin(events, eq(events.id, trainings.eventId)).where(eq(trainings.eventId, eventId)).orderBy(asc(trainings.createdAt));
}

export async function getTraining(db: Database, actor: Actor, eventId: string, trainingId: string) {
  authorize(actor, "event.view", { eventId });
  const training = await findTraining(db, trainingId);
  if (training.eventId !== eventId) throw new AppError("NOT_FOUND", "Eğitim bulunamadı.");
  const [sessions, staff] = await Promise.all([
    db.select().from(trainingSessions).where(eq(trainingSessions.trainingId, trainingId)).orderBy(asc(trainingSessions.startsAt)),
    db.select({ userId: users.id, fullName: users.fullName, role: trainingStaff.role }).from(trainingStaff).innerJoin(users, eq(users.id, trainingStaff.userId))
      .where(eq(trainingStaff.trainingId, trainingId)).orderBy(asc(trainingStaff.role), asc(users.fullName)),
  ]);
  return { training, sessions, staff };
}

/** Eğitime atanabilecek kişiler: etkinlikte eğitmen veya yardımcı eğitmen rolü olanlar. */
export async function listAssignableStaff(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "training.manage", { eventId });
  return db.select({ userId: users.id, fullName: users.fullName, role: eventRoles.role }).from(eventRoles).innerJoin(users, eq(users.id, eventRoles.userId))
    .where(and(eq(eventRoles.eventId, eventId), isNull(eventRoles.revokedAt), inArray(eventRoles.role, ["instructor", "assistant_instructor"]), eq(users.status, "active")))
    .orderBy(asc(eventRoles.role), asc(users.fullName));
}

type TrainingInput = { title: string; description: string | null; staff: { userId: string; role: StaffRole }[] };

async function saveStaff(tx: Transaction, eventId: string, trainingId: string, staff: TrainingInput["staff"]) {
  if (new Set(staff.map((s) => s.userId)).size !== staff.length) throw new AppError("INVALID_INPUT", "Bir kişi aynı eğitimde hem eğitmen hem yardımcı olamaz.");
  for (const { userId, role } of staff) {
    const hasRole = await tx.$count(eventRoles, and(eq(eventRoles.eventId, eventId), eq(eventRoles.userId, userId), eq(eventRoles.role, role), isNull(eventRoles.revokedAt)));
    if (!hasRole) throw new AppError("INVALID_INPUT", "Seçilen kişinin bu etkinlikte uygun rolü yok.");
  }
  const existing = await tx.select().from(trainingStaff).where(eq(trainingStaff.trainingId, trainingId));
  for (const old of existing) {
    const next = staff.find((s) => s.userId === old.userId);
    if (next?.role === old.role) continue;
    const logged = await tx.select({ id: workLogs.id }).from(workLogs).innerJoin(trainingSessions, eq(trainingSessions.id, workLogs.sessionId))
      .where(and(eq(trainingSessions.trainingId, trainingId), eq(workLogs.userId, old.userId))).limit(1);
    if (logged.length) throw new AppError("CONFLICT", "Süre kaydı olan eğitmen çıkarılamaz veya rolü değiştirilemez.");
    await tx.delete(trainingStaff).where(eq(trainingStaff.id, old.id));
  }
  const added = staff.filter((s) => !existing.some((e) => e.userId === s.userId && e.role === s.role));
  if (added.length) await tx.insert(trainingStaff).values(added.map((s) => ({ trainingId, ...s })));
}

export async function saveTraining(db: Database, actor: Actor, eventId: string, trainingId: string | null, input: TrainingInput) {
  authorize(actor, "training.manage", { eventId });
  return db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const values = { title: input.title, description: input.description };
    const [training] = trainingId
      ? await tx.update(trainings).set(values).where(and(eq(trainings.id, trainingId), eq(trainings.eventId, eventId))).returning()
      : await tx.insert(trainings).values({ eventId, ...values }).returning();
    if (!training) throw new AppError("NOT_FOUND", "Eğitim bulunamadı.");
    await saveStaff(tx, eventId, training.id, input.staff);
    await writeAudit(tx, {
      actorId: actor.userId, eventId, action: trainingId ? "training.updated" : "training.created", targetTable: "trainings", targetId: training.id,
      changes: { staff: input.staff.map((s) => `${s.role}:${s.userId}`) },
    });
    return training;
  });
}

export async function deleteTraining(db: Database, actor: Actor, trainingId: string) {
  const training = await findTraining(db, trainingId);
  authorize(actor, "training.manage", { eventId: training.eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, training.eventId);
    for (const table of [trainingSessions, trainingMaterials, trainingQuestions, trainingFeedback, payRates] as const) {
      if (await tx.$count(table, eq(table.trainingId, trainingId))) throw new AppError("CONFLICT", "Oturumu, materyali, sorusu veya tarifesi olan eğitim silinemez.");
    }
    await tx.delete(trainingStaff).where(eq(trainingStaff.trainingId, trainingId));
    await tx.delete(trainings).where(eq(trainings.id, trainingId));
    await writeAudit(tx, { actorId: actor.userId, eventId: training.eventId, action: "training.deleted", targetTable: "trainings", targetId: trainingId });
  });
}

const describe = (s: { startsAt: Date; location: string | null }) => [formatDateTime(s.startsAt), s.location].filter(Boolean).join(", ");

/** Katılımcılara ve eğitimin ekibine uygulama içi bildirim ve e-posta (06.5). */
async function announceChange(tx: Transaction, training: { id: string; eventId: string; title: string }, title: string, body: string, appUrl: string) {
  const staff = await tx.select({ id: trainingStaff.userId }).from(trainingStaff).where(eq(trainingStaff.trainingId, training.id));
  const people = [...(await usersWithRoles(tx, training.eventId, ["participant"])), ...staff.map((s) => s.id)];
  await notifyUsers(tx, people, { type: "program", eventId: training.eventId, title, body, href: `/etkinlikler/${training.eventId}/egitimler/${training.id}`, emailBaseUrl: appUrl });
}

async function scheduleSessionJobs(tx: Transaction, session: { id: string; startsAt: Date; plannedMinutes: number }) {
  await enqueueJob(tx, "session.remind", { sessionId: session.id }, { runAt: new Date(session.startsAt.getTime() - DAY), key: `session.remind:${session.id}` });
  await enqueueJob(tx, "attendance.warn", { sessionId: session.id }, {
    runAt: new Date(session.startsAt.getTime() + (session.plannedMinutes + 60) * 60_000), key: `attendance.warn:${session.id}`,
  });
}

type SessionInput = { startsAt: Date; plannedMinutes: number; location: string | null };

/** Aynı yerde veya aynı eğitmende çakışan oturum uyarılır; hiçbiri sessizce kabul edilmez. */
async function assertNoClash(tx: Transaction, training: { id: string; eventId: string }, input: SessionInput, exceptId: string | null) {
  const end = new Date(input.startsAt.getTime() + input.plannedMinutes * 60_000);
  const [clash] = await tx.select({ title: trainings.title, startsAt: trainingSessions.startsAt }).from(trainingSessions).innerJoin(trainings, eq(trainings.id, trainingSessions.trainingId))
    .where(and(
      eq(trainingSessions.eventId, training.eventId), isNull(trainingSessions.cancelledAt), exceptId ? sql`${trainingSessions.id} <> ${exceptId}` : undefined,
      lt(trainingSessions.startsAt, end), sql`${trainingSessions.startsAt} + make_interval(mins => ${trainingSessions.plannedMinutes}) > ${input.startsAt}`,
      sql`(lower(${trainingSessions.location} collate "tr-x-icu") = lower(${input.location} collate "tr-x-icu") or exists (select 1 from training_staff a join training_staff b on a.user_id = b.user_id
        where a.training_id = ${trainings.id} and b.training_id = ${training.id}))`,
    )).limit(1);
  if (clash) throw new AppError("CONFLICT", `Aynı saatte aynı yerde veya aynı eğitmenle "${clash.title}" var (${formatDateTime(clash.startsAt)}).`);
}

export async function saveSession(db: Database, actor: Actor, trainingId: string, sessionId: string | null, input: SessionInput, appUrl: string) {
  const training = await findTraining(db, trainingId);
  const { eventId } = training;
  authorize(actor, "training.manage", { eventId });
  return db.transaction(async (tx) => {
    const event = await lockEditableEvent(tx, eventId);
    await tx.select({ id: trainings.id }).from(trainings).where(eq(trainings.eventId, eventId)).for("update"); // çakışma denetimi sırayla yapılır
    await assertNoClash(tx, training, input, sessionId);
    if (!sessionId) {
      const [session] = await tx.insert(trainingSessions).values({ eventId, trainingId, ...input }).returning();
      await scheduleSessionJobs(tx, session);
      if (event.status === "published") await announceChange(tx, training, `Yeni oturum: ${training.title}`, describe(input), appUrl);
      await writeAudit(tx, { actorId: actor.userId, eventId, action: "session.created", targetTable: "training_sessions", targetId: session.id });
      return session.id;
    }
    const [before] = await tx.select().from(trainingSessions).where(and(eq(trainingSessions.id, sessionId), eq(trainingSessions.trainingId, trainingId))).for("update");
    if (!before) throw new AppError("NOT_FOUND", "Oturum bulunamadı.");
    if (before.cancelledAt) throw new AppError("CONFLICT", "İptal edilen oturum değiştirilemez. Yeni oturum ekle.");
    if (before.plannedMinutes !== input.plannedMinutes || before.startsAt.getTime() !== input.startsAt.getTime()) {
      if (await tx.$count(workLogs, eq(workLogs.sessionId, sessionId))) throw new AppError("CONFLICT", "Süre kaydı girilen oturumun saati ve süresi değiştirilemez.");
    }
    const [after] = await tx.update(trainingSessions).set(input).where(eq(trainingSessions.id, sessionId)).returning();
    await scheduleSessionJobs(tx, after);
    if (describe(before) !== describe(after) || before.plannedMinutes !== after.plannedMinutes) {
      await announceChange(tx, training, `Program değişti: ${training.title}`, `Eski: ${describe(before)}. Yeni: ${describe(after)}.`, appUrl);
      await writeAudit(tx, {
        actorId: actor.userId, eventId, action: "session.updated", targetTable: "training_sessions", targetId: sessionId, changes: { from: describe(before), to: describe(after), minutes: after.plannedMinutes },
      });
    }
    return sessionId;
  });
}

export async function cancelSession(db: Database, actor: Actor, sessionId: string, appUrl: string) {
  const session = await findSession(db, sessionId);
  authorize(actor, "training.manage", { eventId: session.eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, session.eventId);
    if (await tx.$count(attendanceRecords, eq(attendanceRecords.sessionId, sessionId)) || await tx.$count(workLogs, eq(workLogs.sessionId, sessionId))) {
      throw new AppError("CONFLICT", "Yoklaması veya süre kaydı olan oturum iptal edilemez.");
    }
    const [cancelled] = await tx.update(trainingSessions).set({ cancelledAt: sql`now()` }).where(and(eq(trainingSessions.id, sessionId), isNull(trainingSessions.cancelledAt))).returning();
    if (!cancelled) throw new AppError("CONFLICT", "Oturum zaten iptal edilmiş.");
    const training = await findTraining(tx, session.trainingId);
    await announceChange(tx, training, `Oturum iptal edildi: ${training.title}`, describe(session), appUrl);
    await writeAudit(tx, { actorId: actor.userId, eventId: session.eventId, action: "session.cancelled", targetTable: "training_sessions", targetId: sessionId });
  });
}

/** Oturumdan bir gün önceki hatırlatma (14.10). */
export async function remindSession(db: Database, sessionId: string, appUrl: string) {
  await db.transaction(async (tx) => {
    const [session] = await tx.select().from(trainingSessions).where(eq(trainingSessions.id, sessionId));
    if (!session || session.cancelledAt || session.startsAt <= new Date()) return;
    const training = await findTraining(tx, session.trainingId);
    const staff = await tx.select({ id: trainingStaff.userId }).from(trainingStaff).where(eq(trainingStaff.trainingId, training.id));
    await notifyUsers(tx, [...(await usersWithRoles(tx, session.eventId, ["participant"])), ...staff.map((s) => s.id)], {
      type: "reminder", eventId: session.eventId, title: `Yaklaşan eğitim: ${training.title}`, body: describe(session),
      href: `/etkinlikler/${session.eventId}/egitimler/${training.id}`, key: `session.remind:${sessionId}:${session.startsAt.getTime()}`, emailBaseUrl: appUrl,
    });
  });
}

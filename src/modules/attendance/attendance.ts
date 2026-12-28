import { and, asc, desc, eq, inArray, lt, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { attendanceChanges, attendanceQrCodes, attendanceRecords, eventSettings, participants, trainings, trainingSessions, users } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, can, type Actor } from "../auth/authorization";
import { createSecretToken, hashSecretToken } from "../auth/secret-token";
import { lockEditableEvent } from "../events/event-guard";
import { notifyUsers } from "../notifications/notify";
import { authorizeTrainingTeam, findOwnParticipant, findSession, findTraining, requireParticipant } from "../trainings/training-access";

export type AttendanceStatus = (typeof attendanceRecords.$inferSelect)["status"];
type Session = typeof trainingSessions.$inferSelect;
const MINUTE = 60_000;
/** Yoklama oturumdan yarım saat önce açılır. */
const OPENS_BEFORE_MINUTES = 30;

function assertAttendanceOpen(session: Session, untilEnd: boolean) {
  if (session.cancelledAt) throw new AppError("CLOSED", "Oturum iptal edilmiş.");
  const now = Date.now();
  const start = session.startsAt.getTime();
  if (now < start - OPENS_BEFORE_MINUTES * MINUTE) throw new AppError("CLOSED", "Yoklama, oturumdan 30 dakika önce açılır.");
  if (untilEnd && now > start + session.plannedMinutes * MINUTE) throw new AppError("CLOSED", "Oturum bitti. Yoklamayı elle gir.");
}

const settingsOf = async (db: Database | Transaction, eventId: string) => {
  const [settings] = await db.select().from(eventSettings).where(eq(eventSettings.eventId, eventId));
  if (!settings) throw new AppError("NOT_FOUND", "Etkinlik ayarları eksik.");
  return settings;
};

/** Kısa süreli kod üretir. Veritabanında yalnızca özeti durur (08.2). */
export async function createQrCode(db: Database, actor: Actor, sessionId: string) {
  const session = await findSession(db, sessionId);
  await authorizeTrainingTeam(db, actor, { id: session.trainingId, eventId: session.eventId });
  assertAttendanceOpen(session, true);
  const token = createSecretToken();
  return db.transaction(async (tx) => {
    await lockEditableEvent(tx, session.eventId);
    const { qrValidSeconds } = await settingsOf(tx, session.eventId);
    await tx.delete(attendanceQrCodes).where(and(eq(attendanceQrCodes.sessionId, sessionId), lt(attendanceQrCodes.expiresAt, sql`now()`)));
    await tx.insert(attendanceQrCodes).values({ sessionId, tokenHash: hashSecretToken(token), expiresAt: sql`now() + make_interval(secs => ${qrValidSeconds})` });
    return { token, validSeconds: qrValidSeconds };
  });
}

/** Katılımcı okuttuğu kodla yalnızca kendi yoklamasını verir. Süre, veritabanı saatiyle denetlenir. */
export async function checkInWithQr(db: Database, actor: Actor, token: string) {
  return db.transaction(async (tx) => {
    const [code] = await tx.select({ session: trainingSessions, isValid: sql<boolean>`${attendanceQrCodes.expiresAt} > now()` }).from(attendanceQrCodes)
      .innerJoin(trainingSessions, eq(trainingSessions.id, attendanceQrCodes.sessionId)).where(eq(attendanceQrCodes.tokenHash, hashSecretToken(token)));
    if (!code?.isValid) throw new AppError("CLOSED", "Kodun süresi doldu. Ekrandaki yeni kodu okut.");
    const { session } = code;
    await lockEditableEvent(tx, session.eventId);
    const participant = await requireParticipant(tx, actor, session.eventId);
    assertAttendanceOpen(session, true);
    const { lateAfterMinutes } = await settingsOf(tx, session.eventId);
    const status: AttendanceStatus = Date.now() > session.startsAt.getTime() + lateAfterMinutes * MINUTE ? "late" : "present";
    const [record] = await tx.insert(attendanceRecords).values({ eventId: session.eventId, sessionId: session.id, participantId: participant.id, status, method: "qr" })
      .onConflictDoNothing().returning();
    if (!record) throw new AppError("CONFLICT", "Bu oturumdaki yoklaman zaten alınmış.");
    const training = await findTraining(tx, session.trainingId);
    return { status, title: training.title };
  });
}

/** Oturumun yoklama listesi ve değişiklik geçmişi; yalnızca organizatör ve eğitimin ekibi. */
export async function getSessionAttendance(db: Database, actor: Actor, eventId: string, sessionId: string) {
  const session = await findSession(db, sessionId);
  if (session.eventId !== eventId) throw new AppError("NOT_FOUND", "Oturum bulunamadı.");
  await authorizeTrainingTeam(db, actor, { id: session.trainingId, eventId });
  const [training, rows, changes] = await Promise.all([
    findTraining(db, session.trainingId),
    db.select({ participantId: participants.id, fullName: users.fullName, category: participants.category, status: attendanceRecords.status, method: attendanceRecords.method })
      .from(participants).innerJoin(users, eq(users.id, participants.userId))
      .leftJoin(attendanceRecords, and(eq(attendanceRecords.participantId, participants.id), eq(attendanceRecords.sessionId, sessionId)))
      .where(and(eq(participants.eventId, eventId), sql`(${participants.status} = 'active' or ${attendanceRecords.id} is not null)`)).orderBy(asc(users.fullName)),
    db.select({
      id: attendanceChanges.id, oldStatus: attendanceChanges.oldStatus, newStatus: attendanceChanges.newStatus, reason: attendanceChanges.reason, createdAt: attendanceChanges.createdAt,
      fullName: users.fullName, changedBy: sql<string>`(select c.full_name from users c where c.id = ${attendanceChanges.changedBy})`,
    }).from(attendanceChanges).innerJoin(attendanceRecords, eq(attendanceRecords.id, attendanceChanges.attendanceRecordId))
      .innerJoin(participants, eq(participants.id, attendanceRecords.participantId)).innerJoin(users, eq(users.id, participants.userId))
      .where(eq(attendanceRecords.sessionId, sessionId)).orderBy(desc(attendanceChanges.createdAt)),
  ]);
  return { session, training, rows, changes };
}

/** Elle yoklama. Var olan kaydın değişmesi gerekçe ister ve geçmişe yazılır (08.1, 08.11). */
export async function saveAttendance(db: Database, actor: Actor, sessionId: string, input: { statuses: Record<string, AttendanceStatus>; reason: string | null }) {
  const session = await findSession(db, sessionId);
  const { eventId } = session;
  await authorizeTrainingTeam(db, actor, { id: session.trainingId, eventId });
  assertAttendanceOpen(session, false);
  const ids = Object.keys(input.statuses);
  if (!ids.length) throw new AppError("INVALID_INPUT", "En az bir kişi işaretle.");
  return db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const known = await tx.$count(participants, and(eq(participants.eventId, eventId), inArray(participants.id, ids)));
    if (known !== ids.length) throw new AppError("INVALID_INPUT", "Listede bu etkinliğe ait olmayan biri var.");
    const added = await tx.insert(attendanceRecords).values(ids.map((participantId) => ({ eventId, sessionId, participantId, status: input.statuses[participantId], method: "manual" as const })))
      .onConflictDoNothing().returning({ id: attendanceRecords.id });
    const existing = await tx.select().from(attendanceRecords).where(and(eq(attendanceRecords.sessionId, sessionId), inArray(attendanceRecords.participantId, ids))).for("update");
    const changed = existing.filter((r) => r.status !== input.statuses[r.participantId]);
    if (changed.length && !input.reason) throw new AppError("INVALID_INPUT", "Kayıtlı yoklamayı değiştirmek için gerekçe yaz.");
    for (const record of changed) {
      const newStatus = input.statuses[record.participantId];
      await tx.update(attendanceRecords).set({ status: newStatus, method: "manual" }).where(eq(attendanceRecords.id, record.id));
      await tx.insert(attendanceChanges).values({ attendanceRecordId: record.id, oldStatus: record.status, newStatus, reason: input.reason!, changedBy: actor.userId });
    }
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "attendance.saved", targetTable: "training_sessions", targetId: sessionId, changes: { added: added.length, changed: changed.length } });
    return { added: added.length, changed: changed.length };
  });
}

export type AttendanceSummary = {
  participantId: string; userId: string; fullName: string; category: "programmer" | "designer"; isActive: boolean;
  counted: number; present: number; late: number; excused: number; absent: number; rate: number | null; meetsRequirement: boolean;
};

/**
 * Devam oranı (08.6, 08.7). Yalnızca bitmiş ve yoklaması alınmış oturumlar sayılır; o oturumda kaydı olmayan
 * katılımcı gelmemiş sayılır. Mazeretli oturum paydadan düşer, geç katılım ayardaki yüzde kadar sayılır.
 */
export async function calculateAttendance(db: Database | Transaction, eventId: string, participantId?: string): Promise<AttendanceSummary[]> {
  const settings = await settingsOf(db, eventId);
  const { rows } = await db.execute<Omit<AttendanceSummary, "rate" | "meetsRequirement">>(sql`
    with held as (
      select s.id from training_sessions s where s.event_id = ${eventId} and s.cancelled_at is null
        and s.starts_at + make_interval(mins => s.planned_minutes) <= now() and exists (select 1 from attendance_records r where r.session_id = s.id)
    )
    select p.id as "participantId", u.id as "userId", u.full_name as "fullName", p.category, p.status = 'active' as "isActive",
      count(h.id)::int as counted,
      count(*) filter (where r.status = 'present')::int as present, count(*) filter (where r.status = 'late')::int as late, count(*) filter (where r.status = 'excused')::int as excused,
      count(h.id) filter (where r.id is null or r.status = 'absent')::int as absent
    from participants p join users u on u.id = p.user_id left join held h on true left join attendance_records r on r.session_id = h.id and r.participant_id = p.id
    where p.event_id = ${eventId} ${participantId ? sql`and p.id = ${participantId}` : sql``} group by p.id, u.id order by u.full_name`);
  return rows.map((row) => {
    const required = row.counted - row.excused;
    const rate = required > 0 ? Math.round(((row.present + (row.late * settings.lateAttendancePercent) / 100) / required) * 1000) / 10 : null;
    return { ...row, rate, meetsRequirement: rate === null || rate >= settings.attendanceThresholdPercent };
  });
}

export async function listAttendanceSummary(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "training.manage", { eventId });
  const { attendanceThresholdPercent } = await settingsOf(db, eventId);
  return { threshold: attendanceThresholdPercent, rows: (await calculateAttendance(db, eventId)).filter((r) => r.isActive) };
}

/** Katılımcının kendi durumu (08.8). */
export async function getOwnAttendance(db: Database, actor: Actor, eventId: string) {
  if (!can(actor, "event.participate", { eventId })) return null;
  const participant = await findOwnParticipant(db, actor, eventId);
  if (!participant) return null;
  const [settings, [summary], sessions] = await Promise.all([
    settingsOf(db, eventId), calculateAttendance(db, eventId, participant.id),
    db.select({ id: trainingSessions.id, title: trainings.title, startsAt: trainingSessions.startsAt, status: attendanceRecords.status }).from(trainingSessions)
      .innerJoin(trainings, eq(trainings.id, trainingSessions.trainingId))
      .leftJoin(attendanceRecords, and(eq(attendanceRecords.sessionId, trainingSessions.id), eq(attendanceRecords.participantId, participant.id)))
      .where(and(eq(trainingSessions.eventId, eventId), sql`${trainingSessions.cancelledAt} is null and ${trainingSessions.startsAt} <= now()
        and exists (select 1 from attendance_records any_record where any_record.session_id = ${trainingSessions.id})`)).orderBy(desc(trainingSessions.startsAt)),
  ]);
  return { threshold: settings.attendanceThresholdPercent, summary, sessions };
}

/** Oturumdan sonra çalışır: gelmeyen ve koşulun altında kalan katılımcıyı uyarır (08.9). */
export async function warnAbsentees(db: Database, sessionId: string, appUrl: string) {
  await db.transaction(async (tx) => {
    const [session] = await tx.select().from(trainingSessions).where(eq(trainingSessions.id, sessionId));
    if (!session || session.cancelledAt) return;
    const { attendanceThresholdPercent: threshold } = await settingsOf(tx, session.eventId);
    const records = await tx.select().from(attendanceRecords).where(eq(attendanceRecords.sessionId, sessionId));
    if (!records.length) return;
    const came = new Set(records.filter((r) => r.status !== "absent").map((r) => r.participantId));
    const { title } = await findTraining(tx, session.trainingId);
    for (const row of await calculateAttendance(tx, session.eventId)) {
      if (!row.isActive || row.meetsRequirement || came.has(row.participantId)) continue;
      await notifyUsers(tx, [row.userId], {
        type: "attendance", eventId: session.eventId, title: "Devam oranın sınırın altında", key: `attendance.warn:${sessionId}`, emailBaseUrl: appUrl,
        body: `${title} oturumuna katılmadın. Devam oranın %${row.rate}, gereken en az %${threshold}.`, href: `/etkinlikler/${session.eventId}/devam`,
      });
    }
  });
}

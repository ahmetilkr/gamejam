import { and, eq, sql } from "drizzle-orm";
import { afterAll, expect, test } from "vitest";
import * as s from "@/db/schema";
import { calculateAttendance, checkInWithQr, createQrCode, getOwnAttendance, getSessionAttendance, listAttendanceSummary, saveAttendance, warnAbsentees } from "@/modules/attendance/attendance";
import { adminActor, APP_URL } from "../setup/application-fixtures";
import { roleActor } from "../setup/auth-fixtures";
import { camp, notificationsOf, participantActor, sessionAt } from "../setup/camp-fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
afterAll(close);
const setup = async () => {
  const admin = await adminActor(db);
  return { admin, ...(await camp(db, admin)) };
};
const recordsOf = (sessionId: string) => db.select().from(s.attendanceRecords).where(eq(s.attendanceRecords.sessionId, sessionId));

test("geçerli QR yoklamayı alır, geç kalan geç yazılır, ikinci okutma reddedilir", async () => {
  const { event, training, instructor } = await setup();
  const { actor } = await participantActor(db, event.id);
  const session = await sessionAt(db, training, -0.1);
  const { token } = await createQrCode(db, instructor, session.id);
  expect((await checkInWithQr(db, actor, token)).status).toBe("present");
  await expect(checkInWithQr(db, actor, token)).rejects.toMatchObject({ code: "CONFLICT" });
  const late = await sessionAt(db, training, -0.5);
  expect((await checkInWithQr(db, actor, (await createQrCode(db, instructor, late.id)).token)).status).toBe("late");
});

test("aynı kişi iki cihazdan aynı anda okutsa da tek kayıt oluşur", async () => {
  const { event, training, instructor } = await setup();
  const { actor } = await participantActor(db, event.id);
  const session = await sessionAt(db, training, 0);
  const { token } = await createQrCode(db, instructor, session.id);
  const results = await Promise.allSettled(Array.from({ length: 5 }, () => checkInWithQr(db, actor, token)));
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(await recordsOf(session.id)).toHaveLength(1);
});

test("süresi dolmuş, uydurma veya başka etkinliğin QR kodu reddedilir", async () => {
  const { event, training, instructor } = await setup();
  const { actor } = await participantActor(db, event.id);
  const session = await sessionAt(db, training, 0);
  const { token } = await createQrCode(db, instructor, session.id);
  await db.update(s.attendanceQrCodes).set({ expiresAt: sql`now() - interval '1 second'` }).where(eq(s.attendanceQrCodes.sessionId, session.id));
  await expect(checkInWithQr(db, actor, token)).rejects.toMatchObject({ code: "CLOSED" });
  await expect(checkInWithQr(db, actor, "uydurma")).rejects.toMatchObject({ code: "CLOSED" });
  const other = await setup();
  const otherCode = await createQrCode(db, other.instructor, (await sessionAt(db, other.training, 0)).id);
  await expect(checkInWithQr(db, actor, otherCode.token)).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(await recordsOf(session.id)).toHaveLength(0);
});

test("QR kodunu yalnızca eğitimin ekibi ve organizatör, oturum sırasında üretir", async () => {
  const { event, training, instructor, admin } = await setup();
  const { actor } = await participantActor(db, event.id);
  const now = await sessionAt(db, training, 0);
  await expect(createQrCode(db, actor, now.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(createQrCode(db, await roleActor(db, event.id, "instructor"), now.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await createQrCode(db, admin, now.id);
  for (const start of [2, -5]) await expect(createQrCode(db, instructor, (await sessionAt(db, training, start)).id)).rejects.toMatchObject({ code: "CLOSED" });
});

test("kayıtlı yoklama gerekçesiz değişmez; değişiklik geçmişte kalır", async () => {
  const { event, training, instructor } = await setup();
  const { participant } = await participantActor(db, event.id);
  const session = await sessionAt(db, training, -3);
  await saveAttendance(db, instructor, session.id, { statuses: { [participant.id]: "absent" }, reason: null });
  await expect(saveAttendance(db, instructor, session.id, { statuses: { [participant.id]: "excused" }, reason: null })).rejects.toMatchObject({ code: "INVALID_INPUT" });
  await saveAttendance(db, instructor, session.id, { statuses: { [participant.id]: "excused" }, reason: "Raporunu getirdi" });
  const { rows, changes } = await getSessionAttendance(db, instructor, event.id, session.id);
  expect(rows[0].status).toBe("excused");
  expect(changes[0]).toMatchObject({ oldStatus: "absent", newStatus: "excused", reason: "Raporunu getirdi", changedBy: "Deneme Kişisi" });
  await expect(db.delete(s.attendanceChanges).where(eq(s.attendanceChanges.id, changes[0].id))).rejects.toThrow();
  const stranger = (await participantActor(db, (await setup()).event.id)).participant;
  await expect(saveAttendance(db, instructor, session.id, { statuses: { [stranger.id]: "present" }, reason: null })).rejects.toMatchObject({ code: "INVALID_INPUT" });
});

test("devam oranı ayardaki koşulla hesaplanır, koşulun altındaki uyarılır", async () => {
  const { event, training, instructor, admin } = await setup();
  const people = [await participantActor(db, event.id), await participantActor(db, event.id)];
  const [good, weak] = people.map((p) => p.participant.id);
  const statuses = [["present", "present"], ["late", "absent"], ["excused", "absent"], ["present", null]] as const;
  let last = "";
  for (const [i, [a, b]] of statuses.entries()) {
    const session = await sessionAt(db, training, -50 + i * 3);
    last = session.id;
    await saveAttendance(db, instructor, session.id, { statuses: { [good]: a, ...(b && { [weak]: b }) }, reason: null });
  }
  await sessionAt(db, training, -20); // yoklaması alınmayan oturum sayılmaz
  const rows = await calculateAttendance(db, event.id);
  // 2 tam + 1 geç (%50), 1 mazeretli paydadan düşer: 2,5 / 3
  expect(rows.find((r) => r.participantId === good)).toMatchObject({ counted: 4, rate: 83.3, meetsRequirement: true });
  expect(rows.find((r) => r.participantId === weak)).toMatchObject({ absent: 3, rate: 25, meetsRequirement: false });
  await db.update(s.eventSettings).set({ attendanceThresholdPercent: 90 }).where(eq(s.eventSettings.eventId, event.id));
  expect((await listAttendanceSummary(db, admin, event.id)).rows.every((r) => !r.meetsRequirement)).toBe(true);
  await warnAbsentees(db, last, APP_URL);
  await warnAbsentees(db, last, APP_URL);
  expect((await notificationsOf(db, people[1].actor.userId)).filter((n) => n.type === "attendance")).toHaveLength(1);
  expect((await notificationsOf(db, people[0].actor.userId)).filter((n) => n.type === "attendance")).toHaveLength(0);
  expect((await getOwnAttendance(db, people[1].actor, event.id))!.summary.rate).toBe(25);
  await expect(listAttendanceSummary(db, people[1].actor, event.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(await db.$count(s.auditLogs, and(eq(s.auditLogs.eventId, event.id), eq(s.auditLogs.action, "attendance.saved")))).toBe(4);
});

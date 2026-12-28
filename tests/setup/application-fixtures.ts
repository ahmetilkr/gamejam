import { randomInt, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import * as s from "@/db/schema";
import type { Actor } from "@/modules/auth/authorization";
import { submitApplication } from "@/modules/applications/submission";
import { createEvent, setEventStatus, updateEventPhases } from "@/modules/events/management";
import { createLocalStorage } from "@/modules/files/storage";
import { receiveUpload } from "@/modules/files/uploads";
import { APP_URL, client, createAccount, openSession } from "./auth-fixtures";
import { createDepartment } from "./fixtures";

export const hours = (n: number) => new Date(Date.now() + n * 3_600_000);
export const PDF = Buffer.from("%PDF-1.4\n1 0 obj <</Type /Catalog>> endobj\ntrailer <</Root 1 0 R>>\n%%EOF\n");
export const once = (body: Buffer) => (async function* () { yield body; })();
export function temporaryStorage() {
  const root = mkdtempSync(path.join(tmpdir(), "gamejam-test-"));
  return { root, storage: createLocalStorage(root), remove: () => rmSync(root, { recursive: true, force: true }) };
}
export type TestStorage = ReturnType<typeof createLocalStorage>;

export const adminActor = async (db: Database) => (await openSession(db, (await createAccount(db, { isSystemAdmin: true })).user.id)).actor;

/** Başvurusu açık, yayında bir etkinlik. */
export async function openEvent(db: Database, admin: Actor, capacity: { programmer?: number; designer?: number } = {}, year = 2027) {
  const event = await createEvent(db, admin, {
    name: `Kabul Jam ${randomUUID().slice(0, 6)}`, year, copyFromEventId: null,
    settings: { attendanceThresholdPercent: 70, lateAttendancePercent: 50, invitationResponseHours: 48 },
  });
  await db.update(s.eventSettings).set({ studentEmailDomains: ["ogr.example.test"] }).where(eq(s.eventSettings.eventId, event.id));
  await db.insert(s.eventQuotas).values([
    { eventId: event.id, category: "programmer", capacity: capacity.programmer ?? 2 }, { eventId: event.id, category: "designer", capacity: capacity.designer ?? 1 },
  ]);
  await updateEventPhases(db, admin, event.id, [{ type: "application", startsAt: hours(-24), endsAt: hours(72) }]);
  await setEventStatus(db, admin, event.id, "published");
  return event;
}

export async function applicationInput(db: Database, storage: TestStorage, eventId: string, over: { studentNo?: string; email?: string } = {}) {
  const { token } = await receiveUpload(db, storage, null, { purpose: "transcript", eventId, name: "transkript.pdf", body: once(PDF) });
  return {
    eventId, transcriptToken: token, email: over.email ?? `aday-${randomUUID().slice(0, 8)}@ogr.example.test`,
    studentNo: over.studentNo ?? String(randomInt(1e9, 9e9)), answers: {} as Record<string, unknown>,
    details: { fullName: "Sentetik Aday", phone: "05000000000", departmentId: (await createDepartment(db)).id, gradeYear: 2, gpa: "3.10", category: "programmer" as "programmer" | "designer" },
  };
}

/** Doğrulanmış ve isteğe göre puanlanmış aday; seçim testleri için doğrudan yazılır. */
export async function verifiedApplicant(db: Database, admin: Actor, eventId: string, over: Partial<typeof s.applications.$inferInsert> & { score?: number } = {}) {
  const { score, ...values } = over;
  const [application] = await db.insert(s.applications).values({
    eventId, departmentId: (await createDepartment(db)).id, fullName: "Sentetik Aday", studentNo: String(randomInt(1e9, 9e9)), phone: "05000000000",
    email: `aday-${randomUUID().slice(0, 8)}@ogr.example.test`, gradeYear: 4, gpa: "3.00", category: "programmer", emailVerifiedAt: sql`now()`,
    studentVerifiedAt: sql`now()`, studentVerifiedBy: admin.userId, ...values,
  }).returning();
  if (score !== undefined) {
    let [criterion] = await db.select().from(s.selectionCriteria).where(eq(s.selectionCriteria.eventId, eventId));
    criterion ??= (await db.insert(s.selectionCriteria).values({ eventId, name: "Genel", minScore: "0", maxScore: "100", weight: "100" }).returning())[0];
    const [review] = await db.insert(s.applicationReviews).values({ eventId, applicationId: application.id, reviewerId: admin.userId }).returning();
    await db.insert(s.applicationScores).values({ eventId, reviewId: review.id, criterionId: criterion.id, score: String(score) });
  }
  return application;
}

export async function submit(db: Database, storage: TestStorage, input: Awaited<ReturnType<typeof applicationInput>>) {
  await submitApplication(db, input, client(), APP_URL, storage);
}
export { APP_URL };

import { eq, sql } from "drizzle-orm";
import { afterAll, expect, test } from "vitest";
import * as s from "@/db/schema";
import { listArchive } from "@/modules/archive/archive";
import { listAuditLogs } from "@/modules/audit/list";
import { setEventStatus } from "@/modules/events/management";
import { removeExpiredUploads } from "@/modules/files/uploads";
import { removeExpiredPersonalData, removeOldSecurityRecords } from "@/modules/privacy/retention";
import { listUsers } from "@/modules/users/administration";
import { adminActor, applicationInput, openEvent, submit, temporaryStorage } from "../setup/application-fixtures";
import { openSession, roleActor } from "../setup/auth-fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
const { storage, remove } = temporaryStorage();
afterAll(async () => { remove(); await close(); });

test("saklama süresi dolunca kişisel veri ve transkript silinir, numara ve sonuç kalır", async () => {
  const admin = await adminActor(db);
  const [event, recent] = [await openEvent(db, admin), await openEvent(db, admin)];
  const rows = [];
  for (const e of [event, recent]) {
    const input = await applicationInput(db, storage, e.id);
    await submit(db, storage, input);
    const [row] = await db.update(s.applications).set({ status: "rejected", motivation: "Gizli cümle" }).where(eq(s.applications.studentNo, input.studentNo)).returning();
    await setEventStatus(db, admin, e.id, "archived");
    rows.push(row);
  }
  const [file] = await db.select().from(s.files).where(eq(s.files.id, rows[0].transcriptFileId!));
  await db.update(s.eventArchives).set({ archivedAt: sql`now() - interval '25 months'` }).where(eq(s.eventArchives.eventId, event.id));
  await removeExpiredPersonalData(db);
  await removeExpiredUploads(db, storage);
  const get = async (id: string) => (await db.select().from(s.applications).where(eq(s.applications.id, id)))[0];
  const old = await get(rows[0].id);
  expect(old).toMatchObject({ fullName: "Silinmiş aday", phone: "", gpa: null, motivation: null, transcriptFileId: null, studentNo: rows[0].studentNo, status: "rejected" });
  expect(old.email).not.toContain("ogr.example.test");
  expect(await storage.exists(file.storageKey)).toBe(false);
  expect(await get(rows[1].id)).toMatchObject({ fullName: rows[1].fullName, phone: rows[1].phone, transcriptFileId: rows[1].transcriptFileId });
  expect(await db.$count(s.auditLogs, sql`${s.auditLogs.eventId} = ${event.id} and ${s.auditLogs.action} = 'applications.personal_data_removed'`)).toBe(1);
  await removeExpiredPersonalData(db);
  expect(await db.$count(s.auditLogs, sql`${s.auditLogs.eventId} = ${event.id} and ${s.auditLogs.action} = 'applications.personal_data_removed'`)).toBe(1);
});

test("eski oturum kaydı silinir, süren oturum kalır", async () => {
  const actor = await adminActor(db);
  const { actor: old } = await openSession(db, actor.userId);
  await db.update(s.sessions).set({ expiresAt: sql`now() - interval '40 days'` }).where(eq(s.sessions.id, old.sessionId));
  await removeOldSecurityRecords(db);
  expect(await db.$count(s.sessions, eq(s.sessions.id, old.sessionId))).toBe(0);
  expect(await db.$count(s.sessions, eq(s.sessions.id, actor.sessionId))).toBe(1);
});

test("aramaya yazılan SQL düz metin sayılır; denetim kaydını yalnızca sistem yöneticisi okur", async () => {
  const admin = await adminActor(db);
  for (const query of ["' or 1=1 --", "'; drop table users; --", "\\' union select password_hash from users --", "%"]) {
    expect((await listArchive(db, { query, page: 1 })).total).toBe(0);
    expect((await listUsers(db, admin, { search: query, page: 1 })).total).toBe(0);
    expect((await listAuditLogs(db, admin, { query, page: 1 })).total).toBe(0);
  }
  const event = await openEvent(db, admin);
  const { rows } = await listAuditLogs(db, admin, { query: "event.", eventId: event.id, page: 1 });
  expect(rows.length).toBeGreaterThan(1);
  await expect(listAuditLogs(db, await roleActor(db, event.id, "organizer"), { query: "", page: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" });
});

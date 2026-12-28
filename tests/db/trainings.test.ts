import { eq } from "drizzle-orm";
import { afterAll, describe, expect, test } from "vitest";
import * as s from "@/db/schema";
import { findReadableFile } from "@/modules/files/access";
import { receiveUpload, removeExpiredUploads } from "@/modules/files/uploads";
import { addMaterial, answerQuestion, askQuestion, getTrainingContent, removeMaterial, saveFeedback } from "@/modules/trainings/content";
import { cancelSession, deleteTraining, listSessions, remindSession, saveSession, saveTraining } from "@/modules/trainings/program";
import { adminActor, APP_URL, hours, once, openEvent, PDF, temporaryStorage } from "../setup/application-fixtures";
import { roleActor } from "../setup/auth-fixtures";
import { camp, notificationsOf, participantActor, sessionAt } from "../setup/camp-fixtures";
import { openTestDatabase } from "../setup/test-database";
import { zipOf } from "../setup/zip";

const { db, close } = openTestDatabase();
const disk = temporaryStorage();
afterAll(async () => { disk.remove(); await close(); });
const place = (startsAt: Date, location = "D-201") => ({ startsAt, plannedMinutes: 90, location });

describe("program", () => {
  test("eğitime birden fazla eğitmen ve yardımcı atanır; rolü olmayan atanamaz", async () => {
    const admin = await adminActor(db);
    const { event, training, instructor, assistant } = await camp(db, admin);
    const second = await roleActor(db, event.id, "instructor");
    const helper = await roleActor(db, event.id, "assistant_instructor");
    const staff = [
      { userId: instructor.userId, role: "instructor" as const }, { userId: second.userId, role: "instructor" as const },
      { userId: assistant.userId, role: "assistant_instructor" as const }, { userId: helper.userId, role: "assistant_instructor" as const },
    ];
    await saveTraining(db, admin, event.id, training.id, { title: "Yeni ad", description: "Açıklama", staff });
    expect(await db.$count(s.trainingStaff, eq(s.trainingStaff.trainingId, training.id))).toBe(4);
    const outsider = await roleActor(db, event.id, "jury");
    await expect(saveTraining(db, admin, event.id, training.id, { title: "X", description: null, staff: [{ userId: outsider.userId, role: "instructor" }] })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(saveTraining(db, instructor, event.id, training.id, { title: "X", description: null, staff })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  test("program değişikliği katılımcıya ve eğitmene bildirilir; hatırlatma bir kez gider", async () => {
    const admin = await adminActor(db);
    const { event, training, instructor } = await camp(db, admin);
    const { actor } = await participantActor(db, event.id);
    const id = await saveSession(db, admin, training.id, null, place(hours(48)), APP_URL);
    await saveSession(db, admin, training.id, id, place(hours(50), "D-305"), APP_URL);
    for (const person of [actor, instructor]) {
      const titles = (await notificationsOf(db, person.userId)).map((n) => n.content.title);
      expect(titles).toEqual(expect.arrayContaining(["Yeni oturum: Unity'ye giriş", "Program değişti: Unity'ye giriş"]));
      expect(await db.$count(s.emailOutbox, eq(s.emailOutbox.recipient, person.email))).toBe(2);
    }
    await remindSession(db, id, APP_URL);
    await remindSession(db, id, APP_URL);
    expect((await notificationsOf(db, actor.userId)).filter((n) => n.type === "reminder")).toHaveLength(1);
    const [job] = await db.select().from(s.jobs).where(eq(s.jobs.idempotencyKey, `session.remind:${id}`));
    expect(Math.abs(job.runAt.getTime() - hours(26).getTime())).toBeLessThan(5000);
    await cancelSession(db, admin, id, APP_URL);
    expect((await listSessions(db, actor, event.id))[0].cancelledAt).not.toBeNull();
    await expect(deleteTraining(db, admin, training.id)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  test("aynı yer veya aynı eğitmen aynı saatte iki oturuma verilmez", async () => {
    const admin = await adminActor(db);
    const { event, training, instructor } = await camp(db, admin);
    await saveSession(db, admin, training.id, null, place(hours(48)), APP_URL);
    const other = await saveTraining(db, admin, event.id, null, { title: "Ses tasarımı", description: null, staff: [] });
    await expect(saveSession(db, admin, other.id, null, place(hours(49)), APP_URL)).rejects.toMatchObject({ code: "CONFLICT" });
    await saveSession(db, admin, other.id, null, place(hours(49), "D-900"), APP_URL);
    const third = await saveTraining(db, admin, event.id, null, { title: "Blender", description: null, staff: [{ userId: instructor.userId, role: "instructor" }] });
    await expect(saveSession(db, admin, third.id, null, place(hours(48), "D-901"), APP_URL)).rejects.toMatchObject({ code: "CONFLICT" });
    const concurrent = await Promise.allSettled([1, 2].map(() => saveSession(db, admin, other.id, null, place(hours(80), "D-777"), APP_URL)));
    expect(concurrent.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
});

describe("materyal, soru ve değerlendirme", () => {
  test("materyali yalnızca eğitimin ekibi ekler, yalnızca etkinliktekiler açar", async () => {
    const admin = await adminActor(db);
    const { event, training, instructor } = await camp(db, admin);
    const { actor } = await participantActor(db, event.id);
    const upload = await receiveUpload(db, disk.storage, instructor, { purpose: "training_material", eventId: event.id, name: "sunum.pdf", body: once(PDF) });
    const base = { type: "presentation" as const, title: "Sunum", body: null, url: null };
    const material = await addMaterial(db, instructor, training.id, { ...base, fileToken: upload.token });
    expect(await findReadableFile(db, actor, upload.fileId)).not.toBeNull();
    expect(await findReadableFile(db, null, upload.fileId)).toBeNull();
    const elsewhere = await participantActor(db, (await openEvent(db, admin)).id);
    expect(await findReadableFile(db, elsewhere.actor, upload.fileId)).toBeNull();
    await expect(addMaterial(db, actor, training.id, { ...base, body: "not", fileToken: null })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const unassigned = await roleActor(db, event.id, "instructor");
    await expect(addMaterial(db, unassigned, training.id, { ...base, body: "not", fileToken: null })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await removeMaterial(db, instructor, material.id);
    await removeExpiredUploads(db, disk.storage);
    expect(await db.$count(s.files, eq(s.files.id, upload.fileId))).toBe(0);
  });

  test.each([
    ["klasör dışına çıkan yol", zipOf([["../../kotu.txt", "x"]])], ["program", zipOf([["kur.exe", "MZ"]])],
    ["açılınca sınırı aşan dosya", zipOf([["buyuk.txt", "x"]], { claimedSize: 4_000_000_000 })],
    ["sembolik bağlantı", zipOf([["baglanti", "/etc/passwd"]], { mode: 0o120777 })], ["bozuk arşiv", Buffer.concat([Buffer.from("PK\u0003\u0004"), Buffer.alloc(200)])],
  ])("%s içeren arşiv reddedilir", async (_name, body) => {
    const admin = await adminActor(db);
    const event = await openEvent(db, admin);
    await expect(receiveUpload(db, disk.storage, admin, { purpose: "training_material", eventId: event.id, name: "kod.zip", body: once(body) })).rejects.toMatchObject({ code: "FILE_REJECTED" });
  });
  test("temiz arşiv kabul edilir", async () => {
    const admin = await adminActor(db);
    const event = await openEvent(db, admin);
    await receiveUpload(db, disk.storage, admin, { purpose: "training_material", eventId: event.id, name: "kod.zip", body: once(zipOf([["src/main.cs", "class A {}"]])) });
  });

  test("katılımcı sorar, ekip cevaplar; değerlendirme oturumdan sonra bir kez sayılır", async () => {
    const admin = await adminActor(db);
    const { event, training, instructor, assistant } = await camp(db, admin);
    const { actor } = await participantActor(db, event.id);
    await askQuestion(db, actor, training.id, "Ödev ne zaman?");
    await expect(askQuestion(db, instructor, training.id, "x")).rejects.toMatchObject({ code: "FORBIDDEN" });
    const [question] = (await getTrainingContent(db, actor, training.id)).questions;
    await expect(answerQuestion(db, actor, question.id, "x")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await answerQuestion(db, assistant, question.id, "Cuma");
    expect((await notificationsOf(db, actor.userId)).map((n) => n.type)).toContain("answer");
    await expect(saveFeedback(db, actor, training.id, { rating: 5, comment: null })).rejects.toMatchObject({ code: "CLOSED" });
    await sessionAt(db, training, -3);
    await saveFeedback(db, actor, training.id, { rating: 2, comment: "Hızlıydı" });
    await saveFeedback(db, actor, training.id, { rating: 4, comment: "İyi" });
    expect((await getTrainingContent(db, instructor, training.id)).rating).toEqual({ count: 1, average: 4 });
    expect((await getTrainingContent(db, actor, training.id)).comments).toEqual([]);
  });
});

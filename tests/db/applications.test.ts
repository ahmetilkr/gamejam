import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import { FieldErrors } from "@/lib/errors";
import { saveSelectionCriteria } from "@/modules/applications/criteria";
import { getApplicationForReview, listApplications, saveReview, setStudentVerified } from "@/modules/applications/evaluation";
import { listFormFields, saveFormFields } from "@/modules/applications/form-fields";
import { githubLogin, requestGithubProfile, storeGithubProfile } from "@/modules/applications/github";
import { getOwnApplication, openApplicationLink, sendApplicationLink, updateApplication, withdrawApplication } from "@/modules/applications/submission";
import type { Actor } from "@/modules/auth/authorization";
import { findReadableFile } from "@/modules/files/access";
import { receiveUpload } from "@/modules/files/uploads";
import { adminActor, applicationInput, hours, once, openEvent, PDF, submit, temporaryStorage, verifiedApplicant } from "../setup/application-fixtures";
import { actorWithRole, APP_URL, createAccount, lastEmail, openSession } from "../setup/auth-fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
const { storage, remove } = temporaryStorage();
let admin: Actor;
beforeAll(async () => { admin = await adminActor(db); });
afterAll(async () => { await close(); remove(); });

const tokenFor = async (email: string, subject: string) => /token=([\w-]+)/.exec((await lastEmail(db, email, subject)).body)![1];
const find = async (eventId: string, studentNo: string) =>
  (await db.select().from(s.applications).where(and(eq(s.applications.eventId, eventId), eq(s.applications.studentNo, studentNo))))[0];
const filter = { sort: "score" as const, page: 1 };

describe("başvuru", () => {
  it("üniversite e-postası ister, bağlantı açılınca doğrular, mükerrer başvuruyu reddeder (26.01)", async () => {
    const event = await openEvent(db, admin);
    await expect(submit(db, storage, await applicationInput(db, storage, event.id, { email: "biri@gmail.test" }))).rejects.toBeInstanceOf(FieldErrors);
    const input = await applicationInput(db, storage, event.id);
    await submit(db, storage, input);
    const token = await tokenFor(input.email, `Başvurunu doğrula: ${event.name}`);
    expect(await getOwnApplication(db, token)).toBeNull();
    await openApplicationLink(db, token);
    expect((await find(event.id, input.studentNo)).emailVerifiedAt).not.toBeNull();
    const again = await applicationInput(db, storage, event.id, { studentNo: input.studentNo });
    await expect(submit(db, storage, again)).rejects.toMatchObject({ code: "CONFLICT" });
    const sameEmail = await applicationInput(db, storage, event.id, { email: input.email.toUpperCase().replace("OGR.EXAMPLE.TEST", "ogr.example.test") });
    await expect(submit(db, storage, sameEmail)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("aynı numarayla aynı anda gelen başvurulardan yalnızca biri kalır", async () => {
    const event = await openEvent(db, admin);
    const inputs = await Promise.all(Array.from({ length: 6 }, () => applicationInput(db, storage, event.id, { studentNo: "2020999111" })));
    const results = await Promise.allSettled(inputs.map((i) => submit(db, storage, i)));
    expect(results.some((r) => r.status === "fulfilled")).toBe(true);
    for (const r of results) if (r.status === "rejected") expect(r.reason).toMatchObject({ code: "CONFLICT" });
    expect(await db.$count(s.applications, eq(s.applications.eventId, event.id))).toBe(1);
  });

  it("doğrulanmamış başvuru gerçek öğrenciyi engellemez; dosyası da silinir", async () => {
    const event = await openEvent(db, admin);
    const squatter = await applicationInput(db, storage, event.id, { studentNo: "2020888777" });
    await submit(db, storage, squatter);
    const [old] = await db.select().from(s.files).where(eq(s.files.id, (await find(event.id, "2020888777")).transcriptFileId!));
    const real = await applicationInput(db, storage, event.id, { studentNo: "2020888777" });
    await submit(db, storage, real);
    expect((await find(event.id, "2020888777")).email).toBe(real.email);
    expect(await storage.exists(old.storageKey)).toBe(false);
  });

  it("süre dışında başvuru, yükleme ve güncelleme kapalıdır", async () => {
    const event = await openEvent(db, admin);
    const input = await applicationInput(db, storage, event.id);
    await submit(db, storage, input);
    const token = await tokenFor(input.email, `Başvurunu doğrula: ${event.name}`);
    await openApplicationLink(db, token);
    const late = await applicationInput(db, storage, event.id);
    await db.update(s.eventPhases).set({ endsAt: hours(-1) }).where(eq(s.eventPhases.eventId, event.id));
    const closed = { code: "CLOSED" };
    await expect(submit(db, storage, late)).rejects.toMatchObject(closed);
    await expect(updateApplication(db, token, input, storage)).rejects.toMatchObject(closed);
    await expect(receiveUpload(db, storage, null, { purpose: "transcript", eventId: event.id, name: "t.pdf", body: once(PDF) })).rejects.toMatchObject(closed);
  });

  it("güncellemede yeni transkript eskisini siler ve öğrencilik onayını sıfırlar; geri çekilebilir", async () => {
    const event = await openEvent(db, admin);
    const input = await applicationInput(db, storage, event.id);
    await submit(db, storage, input);
    const token = await tokenFor(input.email, `Başvurunu doğrula: ${event.name}`);
    await openApplicationLink(db, token);
    const before = await find(event.id, input.studentNo);
    const { actor: organizer } = await actorWithRole(db, event.id, "organizer");
    await setStudentVerified(db, organizer, before.id, true);
    const { transcriptToken } = await applicationInput(db, storage, event.id);
    await updateApplication(db, token, { transcriptToken, details: { ...input.details, gradeYear: 3 }, answers: {} }, storage);
    const after = await find(event.id, input.studentNo);
    expect(after).toMatchObject({ gradeYear: 3, studentVerifiedAt: null });
    expect(await db.$count(s.files, eq(s.files.id, before.transcriptFileId!))).toBe(0);
    await withdrawApplication(db, token);
    expect((await getOwnApplication(db, token))?.application.status).toBe("withdrawn");
  });

  it("zorunlu, gizli ve özel alan ayarlarını uygular; zararlı bağlantıyı reddeder", async () => {
    const event = await openEvent(db, admin);
    const base = (await listFormFields(db, event.id, { onlyVisible: false })).map((f) => ({ ...f, isRequired: f.key === "github_url", isVisible: f.key !== "tools" }));
    await saveFormFields(db, admin, event.id, [...base, { id: null, label: "Beden", type: "single_choice", isRequired: true, isVisible: true, options: ["S", "M"] }]);
    const fields = await listFormFields(db, event.id, { onlyVisible: false });
    const name = (key: string) => `alan_${fields.find((f) => f.key === key || f.label === key)!.id}`;
    const input = await applicationInput(db, storage, event.id);
    await expect(submit(db, storage, input)).rejects.toMatchObject({ fields: { [name("github_url")]: "Bu alan zorunlu.", [name("Beden")]: "Bu alan zorunlu." } });
    input.answers = { [name("github_url")]: "javascript:alert(1)", [name("Beden")]: "XL" };
    await expect(submit(db, storage, input)).rejects.toBeInstanceOf(FieldErrors);
    input.answers = { [name("github_url")]: "https://github.com/sentetik", [name("Beden")]: "M", [name("tools")]: "gizli alana yazı" };
    await submit(db, storage, input);
    expect(await find(event.id, input.studentNo)).toMatchObject({ githubUrl: "https://github.com/sentetik", tools: null });
    await expect(saveFormFields(db, admin, event.id, base)).rejects.toMatchObject({ code: "CONFLICT" }); // cevaplanan alan silinmez
  });

  it("bağlantı isteme yanıtı başvurunun varlığını belli etmez", async () => {
    const event = await openEvent(db, admin);
    await expect(sendApplicationLink(db, { eventId: event.id, email: "yok@ogr.example.test" }, APP_URL)).resolves.toBeUndefined();
    await expect(openApplicationLink(db, "uydurma-belirteç")).rejects.toMatchObject({ code: "INVALID_TOKEN" });
  });
});

describe("transkript erişimi (26.06)", () => {
  it("yalnızca o etkinliğin organizatörü ve sahibi açar, açılış kaydedilir", async () => {
    const [event, other] = [await openEvent(db, admin), await openEvent(db, admin)];
    const { user } = await createAccount(db);
    const { fileId } = await receiveUpload(db, storage, null, { purpose: "transcript", eventId: event.id, name: "t.pdf", body: once(PDF) });
    const application = await verifiedApplicant(db, admin, event.id, { transcriptFileId: fileId, email: user.email });
    const { actor: organizer } = await actorWithRole(db, event.id, "organizer");
    for (const actor of [null, (await actorWithRole(db, other.id, "organizer")).actor, (await actorWithRole(db, event.id, "jury")).actor, (await actorWithRole(db, event.id, "participant")).actor]) {
      expect(await findReadableFile(db, actor, fileId)).toBeNull();
    }
    expect(await findReadableFile(db, (await openSession(db, user.id)).actor, fileId)).not.toBeNull();
    expect(await findReadableFile(db, organizer, fileId)).not.toBeNull();
    expect(await db.$count(s.auditLogs, and(eq(s.auditLogs.action, "transcript.viewed"), eq(s.auditLogs.targetId, application.id), eq(s.auditLogs.actorId, organizer.userId)))).toBe(1);
  });
});

describe("değerlendirme", () => {
  const criteria = [{ id: null, name: "Kod", minScore: 0, maxScore: 10, weight: 60 }, { id: null, name: "Motivasyon", minScore: 1, maxScore: 5, weight: 40 }];

  it("ağırlık toplamı 100 değilse kaydetmez; puan verilen kriterin aralığı değişmez", async () => {
    const event = await openEvent(db, admin);
    await expect(saveSelectionCriteria(db, admin, event.id, [{ ...criteria[0], weight: 50 }, criteria[1]])).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await saveSelectionCriteria(db, admin, event.id, criteria);
    const application = await verifiedApplicant(db, admin, event.id);
    const saved = await db.select().from(s.selectionCriteria).where(eq(s.selectionCriteria.eventId, event.id));
    const by = (name: string) => saved.find((c) => c.name === name)!;
    await saveReview(db, admin, application.id, { note: "yalnızca ben", scores: { [by("Kod").id]: 5, [by("Motivasyon").id]: 5 } });
    await expect(saveSelectionCriteria(db, admin, event.id, saved.map((c) => ({ id: c.id, name: c.name, minScore: 0, maxScore: 20, weight: Number(c.weight) })))).rejects.toMatchObject({ code: "CONFLICT" });
    // 60 × 0,5 + 40 × 1 = 70
    const { rows } = await listApplications(db, admin, event.id, filter);
    expect(Number(rows[0].reviewScore)).toBe(70);
  });

  it("değerlendirmeler bağımsızdır: puanını tamamlamayan başkasınınkini, kimse başkasının notunu göremez", async () => {
    const event = await openEvent(db, admin);
    await saveSelectionCriteria(db, admin, event.id, criteria);
    const application = await verifiedApplicant(db, admin, event.id);
    const [a, b] = [(await actorWithRole(db, event.id, "organizer")).actor, (await actorWithRole(db, event.id, "organizer")).actor];
    const ids = (await db.select().from(s.selectionCriteria).where(eq(s.selectionCriteria.eventId, event.id))).map((c) => c.id);
    await saveReview(db, a, application.id, { note: "gizli not", scores: Object.fromEntries(ids.map((id) => [id, 5])) });
    const before = await getApplicationForReview(db, b, event.id, application.id);
    expect(before.others).toEqual([]);
    expect(before.totalScore).toBeNull();
    await expect(saveReview(db, b, application.id, { note: null, scores: { [ids[0]]: 5 } })).rejects.toBeInstanceOf(FieldErrors);
    await saveReview(db, b, application.id, { note: null, scores: Object.fromEntries(ids.map((id) => [id, 4])) });
    const after = await getApplicationForReview(db, b, event.id, application.id);
    expect(after.others).toHaveLength(1);
    expect(JSON.stringify(after)).not.toContain("gizli not");
    const { actor: jury } = await actorWithRole(db, event.id, "jury");
    await expect(getApplicationForReview(db, jury, event.id, application.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("önceki yıl reddedileni tanır, ek puan ve sınıf önceliği verir (26.03)", async () => {
    const past = await openEvent(db, admin, {}, 2026);
    const event = await openEvent(db, admin);
    await db.update(s.eventSettings).set({ gradeBonusPoints: { "2": 5, "3": 5 }, previousRejectionBonusPoints: "7" }).where(eq(s.eventSettings.eventId, event.id));
    const studentNo = "2019123456";
    await verifiedApplicant(db, admin, past.id, { studentNo, status: "rejected" });
    await verifiedApplicant(db, admin, event.id, { studentNo, gradeYear: 3, score: 60 });
    await verifiedApplicant(db, admin, event.id, { gradeYear: 4, score: 70 });
    const { rows } = await listApplications(db, admin, event.id, filter);
    expect(rows.map((r) => [Number(r.totalScore), r.previouslyRejected])).toEqual([[72, true], [70, false]]);
    expect((await listApplications(db, admin, event.id, { ...filter, previouslyRejected: true })).total).toBe(1);
    expect((await listApplications(db, admin, event.id, { ...filter, gradeYear: 4, category: "programmer", search: "SENTETİK" })).total).toBe(1);
  });

  it("arama Türkçe harfleri büyük küçük ayırmadan bulur (04.1)", async () => {
    const event = await openEvent(db, admin);
    for (const fullName of ["Irmak Ergin", "Lara Işık", "İlker Şahin"]) await verifiedApplicant(db, admin, event.id, { fullName });
    const find = async (search: string) => (await listApplications(db, admin, event.id, { ...filter, search })).rows.map((r) => r.fullName);
    for (const search of ["Irmak", "ırmak", "IRMAK", "irmak"]) expect(await find(search)).toEqual(["Irmak Ergin"]);
    for (const search of ["Işık", "IŞIK", "isik"]) expect(await find(search)).toEqual(["Lara Işık"]);
    expect(await find("ilker şahin")).toEqual(["İlker Şahin"]);
    expect(await find("%")).toEqual([]);
    expect(await find("  ")).toHaveLength(3);
  });
});

describe("GitHub (26.21)", () => {
  it("profil adresini ayıklar, bilgiyi kaydeder; servis kapalıyken değerlendirme sürer", async () => {
    expect(githubLogin("https://github.com/ornek-kisi/proje")).toBe("ornek-kisi");
    for (const bad of [null, "https://evil.test/github.com/x", "https://github.com.evil.test/x", "https://github.com/../x y"]) expect(githubLogin(bad)).toBeNull();
    const server = createServer((req, res) => {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(req.url!.includes("/repos")
        ? [{ name: "oyun", stargazers_count: 3, language: "C#", updated_at: "2026-01-01", fork: false }, { name: "kopya", stargazers_count: 99, language: "Go", updated_at: "2026-01-01", fork: true }]
        : { login: "ornek", followers: 4, public_repos: 2, created_at: "2020-01-01" }));
    }).listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    const event = await openEvent(db, admin);
    const application = await verifiedApplicant(db, admin, event.id, { githubUrl: "https://github.com/ornek", score: 50 });
    await requestGithubProfile(db, admin, application.id);
    await storeGithubProfile(db, { baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}` }, application.id);
    expect((await getApplicationForReview(db, admin, event.id, application.id)).github).toMatchObject({ status: "ok", data: { languages: [{ name: "C#", count: 1 }] } });
    await new Promise((r) => server.close(r));
    await storeGithubProfile(db, { baseUrl: "http://127.0.0.1:9" }, application.id);
    await storeGithubProfile(db, { baseUrl: null }, application.id);
    const view = await getApplicationForReview(db, admin, event.id, application.id);
    expect(view.github?.status).toBe("failed");
    const [criterion] = view.criteria;
    await saveReview(db, admin, application.id, { note: null, scores: { [criterion.id]: 80 } });
  });
});

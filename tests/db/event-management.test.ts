import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import { getEventConfiguration, saveFaq, updateEventSettings, updateEventTheme, type EditableSettings } from "@/modules/events/configuration";
import { createEvent, setEventStatus, updateEventDetails, updateEventPhases } from "@/modules/events/management";
import { getHomePage } from "@/modules/events/home-page";
import { getEventPage, listPublicEvents } from "@/modules/events/public-page";
import { DEFAULT_COLORS } from "@/modules/events/theme-options";
import { findReadableFile } from "@/modules/files/access";
import { createLocalStorage, type FileStorage } from "@/modules/files/storage";
import { claimUpload, receiveUpload, removeExpiredUploads } from "@/modules/files/uploads";
import type { Actor } from "@/modules/auth/authorization";
import { actorWithRole, createAccount, openSession } from "../setup/auth-fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
let root: string;
let storage: FileStorage;
let admin: Actor;
beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), "gamejam-test-"));
  storage = createLocalStorage(root);
  admin = (await openSession(db, (await createAccount(db, { isSystemAdmin: true })).user.id)).actor;
});
afterAll(async () => { await close(); await rm(root, { recursive: true, force: true }); });

const required = { attendanceThresholdPercent: 70, lateAttendancePercent: 50, invitationResponseHours: 72 };
const settings: EditableSettings = {
  ...required, gradeBonusPoints: { "1": 5 }, previousRejectionBonusPoints: "3", selectionTieBreaker: "earliest_application", quotaHeldOn: "invitation",
  studentVerification: "organizer", studentEmailDomains: ["ogr.example.test"], publicVoteRequiresLogin: true, teamCount: 5, programmersPerTeam: 2, designersPerTeam: 1,
};
const day = (n: number) => new Date(Date.UTC(2027, 0, n));
const phases = [
  { type: "application" as const, startsAt: day(1), endsAt: day(10) }, { type: "training" as const, startsAt: day(12), endsAt: day(20) },
];
const newEvent = (copyFromEventId: string | null = null, name = "Kış Jam") => createEvent(db, admin, { name, year: 2027, copyFromEventId, settings: required });
type ThemeInput = Parameters<typeof updateEventTheme>[3];
const theme = (over: Partial<ThemeInput> = {}): ThemeInput => ({
  colors: DEFAULT_COLORS, fontFamily: "nunito", homeLayout: { hero: "poster" as const, sections: [] }, images: { logo: { remove: false }, cover: { remove: false }, background: { remove: false } }, ...over,
});
const png = () => sharp({ create: { width: 40, height: 40, channels: 3, background: "#224466" } }).png().toBuffer();
const upload = (actor: Actor | null, eventId: string, name: string, body: Buffer) =>
  receiveUpload(db, storage, actor, { purpose: "theme_image", eventId, name, body: (async function* () { yield body; })() });

const homeEventIds = async () => { const { featured, others } = await getHomePage(db, new Date()); return [featured, ...others].map((e) => e?.id); };

describe("etkinlik yönetimi", () => {
  it("yalnızca sistem yöneticisi etkinlik ekler; organizatör yalnızca kendi etkinliğini değiştirir", async () => {
    const [own, other] = [await newEvent(), await newEvent()];
    expect(own.slug).not.toBe(other.slug);
    const { actor: organizer } = await actorWithRole(db, own.id, "organizer");
    await expect(createEvent(db, organizer, { name: "Olmaz", year: 2027, copyFromEventId: null, settings: required })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await updateEventPhases(db, organizer, own.id, phases);
    await expect(updateEventPhases(db, organizer, other.id, phases)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(getEventConfiguration(db, organizer, other.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const { actor: jury } = await actorWithRole(db, own.id, "jury");
    await expect(updateEventSettings(db, jury, own.id, { settings, capacities: { programmer: 1, designer: 1 } })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("yayın için başvuru tarihi ister, ters tarihleri reddeder", async () => {
    const event = await newEvent();
    await expect(setEventStatus(db, admin, event.id, "published")).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(updateEventPhases(db, admin, event.id, [{ type: "jam", startsAt: day(5), endsAt: day(5) }])).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(updateEventPhases(db, admin, event.id, [phases[1], { ...phases[0], startsAt: day(15), endsAt: day(16) }])).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await updateEventPhases(db, admin, event.id, phases);
    await setEventStatus(db, admin, event.id, "published");
    expect((await listPublicEvents(db)).some((e) => e.id === event.id)).toBe(true);
    expect(await homeEventIds()).toContain(event.id);
  });

  it("kopyalanan etkinliğin teması ve ayarları özgün etkinlikten bağımsızdır (26.20)", async () => {
    const source = await newEvent();
    await updateEventSettings(db, admin, source.id, { settings, capacities: { programmer: 20, designer: 10 } });
    await updateEventTheme(db, admin, source.id, theme());
    await saveFaq(db, admin, source.id, { faqId: null, question: "Ücretli mi?", answer: "Hayır.", position: 1 });
    await updateEventPhases(db, admin, source.id, phases);
    await db.update(s.eventQuotas).set({ filled: 4 }).where(eq(s.eventQuotas.eventId, source.id));

    const copy = await newEvent(source.id, "Kopya");
    const copied = await getEventConfiguration(db, admin, copy.id);
    expect(copied.settings).toMatchObject({ teamCount: 5, gradeBonusPoints: { "1": 5 } });
    expect(copied.quotas.map((q) => [q.category, q.capacity, q.filled]).sort()).toEqual([["designer", 10, 0], ["programmer", 20, 0]]);
    expect(copied.faqs).toHaveLength(1);
    expect(copied.phases).toHaveLength(0);

    await updateEventTheme(db, admin, copy.id, theme({ colors: { background: "#101010", surface: "#181818", text: "#ffffff", accent: "#ffcc00" }, fontFamily: "fraunces" }));
    const after = await getEventConfiguration(db, admin, source.id);
    expect(after.theme).toMatchObject({ colors: DEFAULT_COLORS, fontFamily: "nunito" });
  });

  it("dolu yerin altına inen kontenjanı ve okunmayan renkleri kaydetmez", async () => {
    const event = await newEvent();
    await updateEventSettings(db, admin, event.id, { settings, capacities: { programmer: 5, designer: 5 } });
    await db.update(s.eventQuotas).set({ filled: 3 }).where(eq(s.eventQuotas.eventId, event.id));
    await expect(updateEventSettings(db, admin, event.id, { settings: { ...settings, teamCount: 9 }, capacities: { programmer: 5, designer: 2 } })).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await getEventConfiguration(db, admin, event.id)).settings.teamCount).toBe(5);
    await expect(updateEventTheme(db, admin, event.id, theme({ colors: { background: "#ffffff", surface: "#ffffff", text: "#cccccc", accent: "#000000" } }))).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });

  it("arşivlenen etkinlikte hiçbir ayar değişmez; arşivden yalnızca sistem yöneticisi çıkarır", async () => {
    const event = await newEvent();
    const { actor: organizer } = await actorWithRole(db, event.id, "organizer");
    await updateEventPhases(db, admin, event.id, phases);
    await setEventStatus(db, organizer, event.id, "published");
    await setEventStatus(db, organizer, event.id, "archived");
    const archived = { code: "ARCHIVED" };
    await expect(updateEventPhases(db, organizer, event.id, phases)).rejects.toMatchObject(archived);
    await expect(updateEventTheme(db, organizer, event.id, theme())).rejects.toMatchObject(archived);
    await expect(saveFaq(db, organizer, event.id, { faqId: null, question: "Soru?", answer: "x", position: 1 })).rejects.toMatchObject(archived);
    const { event: row } = await getEventConfiguration(db, organizer, event.id);
    await expect(updateEventDetails(db, organizer, event.id, { ...row, name: "Yeni ad" })).rejects.toMatchObject(archived);
    await expect(setEventStatus(db, organizer, event.id, "published")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await setEventStatus(db, admin, event.id, "published");
  });

  it("taslağı yalnızca yönetene, özel etkinliği yalnızca rolü olana gösterir; kişisel bilgi sızdırmaz", async () => {
    const event = await newEvent();
    const { actor: organizer, user } = await actorWithRole(db, event.id, "organizer");
    const { actor: jury } = await actorWithRole(db, event.id, "jury");
    expect(await getEventPage(db, null, event.slug)).toBeNull();
    expect(await getEventPage(db, jury, event.slug)).toBeNull();
    const page = await getEventPage(db, organizer, event.slug);
    expect(page?.organizers).toHaveLength(1);
    expect(JSON.stringify(page)).not.toContain(user.email);
    await updateEventPhases(db, admin, event.id, phases);
    await setEventStatus(db, admin, event.id, "published");
    await db.update(s.events).set({ visibility: "private" }).where(eq(s.events.id, event.id));
    expect(await getEventPage(db, null, event.slug)).toBeNull();
    expect(await getEventPage(db, jury, event.slug)).not.toBeNull();
    expect((await listPublicEvents(db)).some((e) => e.id === event.id)).toBe(false);
    expect(await homeEventIds()).not.toContain(event.id);
  });
});

describe("dosya yükleme", () => {
  it("yetkisiz yüklemeyi, uzantısı değiştirilmiş dosyayı ve bozuk görseli reddeder, geçici dosya bırakmaz", async () => {
    const event = await newEvent();
    const { actor: jury } = await actorWithRole(db, event.id, "jury");
    await expect(upload(jury, event.id, "a.png", await png())).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(upload(null, event.id, "a.png", await png())).rejects.toMatchObject({ code: "FORBIDDEN" });
    const rejected = { code: "FILE_REJECTED" };
    await expect(upload(admin, event.id, "a.png", Buffer.from("MZ program"))).rejects.toMatchObject(rejected);
    await expect(upload(admin, event.id, "a.exe", await png())).rejects.toMatchObject(rejected);
    await expect(upload(admin, event.id, "a.png", (await png()).subarray(0, 40))).rejects.toMatchObject(rejected);
    await expect(upload(admin, event.id, "a.png", Buffer.alloc(11 * 1024 * 1024, 1))).rejects.toMatchObject(rejected);
    expect(await readdir(path.join(root, "tmp"))).toEqual([]);
  });

  it("belirteç yalnızca yükleyen kişi ve aynı etkinlik için bir kez geçerlidir", async () => {
    const [event, other] = [await newEvent(), await newEvent()];
    const { actor: organizer } = await actorWithRole(db, event.id, "organizer");
    const { token, fileId } = await upload(organizer, event.id, "../../kapak.png", await png());
    const claim = (actor: Actor, eventId: string) => db.transaction((tx) => claimUpload(tx, actor, { token, purpose: "theme_image", eventId }));
    await expect(claim(admin, event.id)).rejects.toMatchObject({ code: "FILE_REJECTED" });
    await expect(claim(organizer, other.id)).rejects.toMatchObject({ code: "FILE_REJECTED" });
    await updateEventTheme(db, organizer, event.id, theme({ images: { logo: { remove: false }, cover: { token, remove: false }, background: { remove: false } } }));
    expect((await getEventConfiguration(db, organizer, event.id)).theme.coverFileId).toBe(fileId);
    await expect(claim(organizer, event.id)).rejects.toMatchObject({ code: "FILE_REJECTED" });
    const file = await findReadableFile(db, null, fileId);
    expect(file).toMatchObject({ originalName: "kapak.png", mimeType: "image/webp" });
  });

  it("kaydedilmeyen dosyayı süresi dolunca siler, kuralı olmayan özel dosyayı kimseye açmaz", async () => {
    const event = await newEvent();
    const { fileId } = await upload(admin, event.id, "a.png", await png());
    await db.update(s.files).set({ purpose: "certificate", visibility: "private" }).where(eq(s.files.id, fileId));
    expect(await findReadableFile(db, admin, fileId)).toBeNull();
    const [{ key }] = await db.update(s.files).set({ claimExpiresAt: new Date(0) }).where(eq(s.files.id, fileId)).returning({ key: s.files.storageKey });
    expect(await storage.exists(key)).toBe(true);
    await removeExpiredUploads(db, storage);
    expect(await storage.exists(key)).toBe(false);
    expect(await db.$count(s.files, eq(s.files.id, fileId))).toBe(0);
  });
});

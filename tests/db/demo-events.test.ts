import { eq, inArray, like, sql } from "drizzle-orm";
import { afterAll, expect, test } from "vitest";
import * as s from "@/db/schema";
import { getArchive } from "@/modules/archive/archive";
import { listPosts } from "@/modules/media/media";
import { buildTimeline } from "@/modules/media/timeline";
import { getEventReports } from "@/modules/reports/reports";
import { createDemoEvents, DEMO_SLUGS } from "../../scripts/demo-events.mjs";
import { adminActor, temporaryStorage } from "../setup/application-fixtures";
import { createDepartment, createUser } from "../setup/fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
const { storage, remove } = temporaryStorage();
afterAll(async () => {
  // Dosyaları silinen örnek etkinlikler tarayıcı testlerinde yeniden kullanılmasın.
  await db.update(s.events).set({ slug: sql`${s.events.slug} || '-' || left(${s.events.id}::text, 8)` }).where(inArray(s.events.slug, Object.values(DEMO_SLUGS)));
  await db.update(s.games).set({ slug: sql`${s.games.slug} || '-' || left(${s.games.id}::text, 8)` }).where(like(s.games.slug, "demo-%"));
  await db.update(s.users).set({ email: sql`${s.users.id} || '@example.test'` }).where(like(s.users.email, "demo-aday-%"));
  remove();
  await close();
});

test("üç örnek etkinlik kurulur, ikinci çalıştırma hiçbir şeyi çoğaltmaz", { timeout: 30_000 }, async () => {
  const admin = await adminActor(db);
  const user = async () => (await createUser(db)).id;
  const staff = { admin: admin.userId, organizer: await user(), organizer2: await user(), instructor: await user(), assistant: await user(), jury: await user(), participant: await user() };
  const departments = [(await createDepartment(db)).id, (await createDepartment(db)).id];
  const ids = await createDemoEvents(db, storage, staff, departments);
  const counts = () => Promise.all([s.applications, s.participants, s.games, s.files, s.mediaPosts, s.certificates].flatMap((table) => Object.values(ids).map((id) => db.$count(table, eq(table.eventId, id)))));
  const before = await counts();
  expect(await createDemoEvents(db, storage, staff, departments)).toEqual(ids);
  expect(await counts()).toEqual(before);
  // Eski sürümün kapağı etkinlikten de arşiv kopyasından da kalkar.
  const { themeSnapshot } = (await getArchive(db, ids.archived))!;
  const [oldCover] = await db.insert(s.files).values({ storageKey: `eski-${ids.archived}`, originalName: "mevsim.webp", mimeType: "image/webp", sizeBytes: 1, purpose: "theme_image", sha256: "0".repeat(64), eventId: ids.archived }).returning();
  await db.update(s.eventThemes).set({ coverFileId: oldCover.id }).where(eq(s.eventThemes.eventId, ids.archived));
  await db.update(s.eventArchives).set({ themeSnapshot: { ...themeSnapshot, coverFileId: oldCover.id } }).where(eq(s.eventArchives.eventId, ids.archived));
  await createDemoEvents(db, storage, staff, departments);
  expect((await getArchive(db, ids.archived))!.themeSnapshot).toEqual({ ...themeSnapshot, coverFileId: null });
  expect((await db.select().from(s.eventThemes).where(eq(s.eventThemes.eventId, ids.archived)))[0].coverFileId).toBeNull();
  // Eski yeşil tema yenilenir, elle seçilen renk kalır.
  const theme = async () => (await db.select({ colors: s.eventThemes.colors }).from(s.eventThemes).where(eq(s.eventThemes.eventId, ids.open)))[0].colors;
  const colors = await theme();
  const green = { background: "#0d2018", surface: "#163226", text: "#effaf0", accent: "#ff9ec4" };
  const custom = { ...green, accent: "#ffd166" };
  for (const [stored, expected] of [[custom, custom], [green, colors]]) {
    await db.update(s.eventThemes).set({ colors: stored }).where(eq(s.eventThemes.eventId, ids.open));
    await createDemoEvents(db, storage, staff, departments);
    expect(await theme()).toEqual(expected);
  }
  const { summary } = (await getArchive(db, ids.archived))!;
  expect(summary).toMatchObject({ topic: "Yankı", stats: { applications: 24, participants: 15, teams: 5, games: 5 } });
  expect(summary.results!.ranking[0].name).toBe("Yankı Vadisi");
  // Galerideki sekiz fotoğraf iki güne yayılır, hiçbiri desteye girmez.
  const { posts } = await listPosts(db, null, { eventId: ids.archived, page: 1 });
  expect(buildTimeline(posts.flatMap((p) => p.items.map((i) => ({ time: +i.takenAt! })))).stops).toHaveLength(8);
  const { reports, headline } = await getEventReports(db, admin, ids.running);
  expect(headline).toMatchObject({ participants: 24, teams: 8, submitted: 3 });
  expect(reports.filter((r) => !r.rows.length).map((r) => r.key)).toEqual(["sonuclar"]);
  expect((await getEventReports(db, admin, ids.open)).reports.find((r) => r.key === "tekrar-basvuru")!.rows[1][1]).toBe(4);
});

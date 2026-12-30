import { eq } from "drizzle-orm";
import { afterAll, expect, test } from "vitest";
import * as s from "@/db/schema";
import { getArchive, listArchive } from "@/modules/archive/archive";
import { setEventStatus } from "@/modules/events/management";
import { DEFAULT_COLORS } from "@/modules/events/theme-options";
import { setGamePublished } from "@/modules/games/games";
import { withdrawParticipant } from "@/modules/participants/withdraw";
import { compareEvents, getEventReports } from "@/modules/reports/reports";
import { reportCsv, reportExcel, reportPdf } from "@/modules/reports/export";
import { saveSponsor } from "@/modules/resources/sponsors";
import { adminActor, APP_URL, hours, openEvent, verifiedApplicant } from "../setup/application-fixtures";
import { roleActor } from "../setup/auth-fixtures";
import { jam, setJam, submittedGame } from "../setup/jam-fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
afterAll(close);

/** Bir oyunu yayınlanmış, ikincisi yayınlanmamış, sonuçlu etkinlik. */
async function finished() {
  const admin = await adminActor(db);
  const c = await jam(db, admin);
  const applicant = await verifiedApplicant(db, admin, c.event.id, { fullName: "Gizli Aday", phone: "05551112233", studentNo: "2099887766" });
  const games = [await submittedGame(db, c.teams[0].actor, c.teams[0].team.id, "Yankı Vadisi"), await submittedGame(db, c.teams[1].actor, c.teams[1].team.id, "Saklı Oyun")];
  await setJam(db, admin, c.event.id, -5, -0.001);
  await setGamePublished(db, admin, games[0].id, true);
  await db.insert(s.jamTopics).values({ eventId: c.event.id, topic: "Işığın Sesi", revealAt: hours(-4) });
  await db.insert(s.eventResults).values(games.map((g, i) => ({ eventId: c.event.id, gameId: g.id, finalScore: String(90 - i * 10), rank: i + 1 })));
  await saveSponsor(db, admin, c.event.id, null, { name: "Örnek Stüdyo", url: null, category: "Altın", logoToken: null });
  return { ...c, admin, games, applicant };
}

test("arşiv, etkinliğin o anki hâlini saklar; kişisel veri ve açıklanmamış bilgi içermez", async () => {
  const { admin, event, teams, applicant } = await finished();
  const extra = await jam(db, admin, 1);
  await db.insert(s.eventThemes).values({ eventId: event.id, colors: { accent: "#7a1f5a" } }).onConflictDoUpdate({ target: s.eventThemes.eventId, set: { colors: { accent: "#7a1f5a" } } });
  await setEventStatus(db, admin, event.id, "archived");
  const first = (await getArchive(db, event.id))!;
  // Seçilmemiş renkler de saklanır; sitenin varsayılanı değişince arşiv değişmez (18.1).
  expect(first.themeSnapshot.colors).toEqual({ ...DEFAULT_COLORS, accent: "#7a1f5a" });
  expect(first.summary).toMatchObject({ topic: "Işığın Sesi", results: null, stats: { applications: 1, participants: 2, teams: 2, games: 1 } });
  expect(first.summary.games.map((g) => g.name)).toEqual(["Yankı Vadisi"]);
  const text = JSON.stringify(first.summary);
  for (const secret of [applicant.fullName, applicant.phone, applicant.studentNo, applicant.email, teams[0].actor.email, "Saklı Oyun"]) expect(text).not.toContain(secret);

  // Sonraki değişiklikler geçmişi etkilemez (18.12).
  await db.update(s.users).set({ fullName: "Sonradan Değişen" }).where(eq(s.users.id, teams[0].actor.userId));
  await setEventStatus(db, admin, extra.event.id, "archived");
  expect((await getArchive(db, event.id))!.summary).toEqual(first.summary);

  // Sonuç açıklandıktan sonra yeniden arşivlenirse sıralama da girer.
  await setEventStatus(db, admin, event.id, "published");
  await db.update(s.eventSettings).set({ resultsAnnouncedAt: hours(-1) }).where(eq(s.eventSettings.eventId, event.id));
  await withdrawParticipant(db, admin, teams[1].participant.id, "Ayrıldı", APP_URL);
  await setEventStatus(db, admin, event.id, "archived");
  const second = (await getArchive(db, event.id))!.summary;
  expect(second.results!.ranking.map((r) => r.score)).toEqual([90, 80]);
  expect(second.stats.participants).toBe(1);
  expect(second.teams[1].members).toEqual([]);
});

test("arşivde yıl süzgeci ve Türkçe arama çalışır; özel ve liste dışı etkinlik görünmez", async () => {
  const { admin, event } = await finished();
  await setEventStatus(db, admin, event.id, "archived");
  const find = async (query: string, year?: number) => (await listArchive(db, { query, year, page: 1 })).rows.some((r) => r.id === event.id);
  const name = (await getArchive(db, event.id))!.summary.name;
  expect(await find(name)).toBe(true);
  expect(await find(name, 2027)).toBe(true);
  expect(await find(name, 2020)).toBe(false);
  await db.update(s.events).set({ year: 2019 }).where(eq(s.events.id, event.id));
  for (const query of ["IŞIĞIN", "yankı vadisi", "YANKI", "takım 1"]) expect(await find(query, 2019)).toBe(true);
  expect(await find("%", 2019)).toBe(false);
  for (const visibility of ["unlisted", "private"] as const) {
    await db.update(s.events).set({ visibility }).where(eq(s.events.id, event.id));
    expect(await find(name)).toBe(false);
  }
});

test("raporlar süzülür, toplamlar tutar ve yalnızca etkinliği yönetene açıktır", async () => {
  const { admin, event, teams, applicant } = await finished();
  const earlier = await openEvent(db, admin, {}, 2026);
  await verifiedApplicant(db, admin, earlier.id, { studentNo: applicant.studentNo, status: "rejected" });
  await verifiedApplicant(db, admin, event.id, { category: "designer", gradeYear: 2 });
  await verifiedApplicant(db, admin, event.id, { emailVerifiedAt: null }); // doğrulanmamış başvuru sayılmaz
  const organizer = await roleActor(db, event.id, "organizer");
  const { reports, headline } = await getEventReports(db, organizer, event.id);
  const rows = (key: string) => reports.find((r) => r.key === key)!.rows;
  expect(headline).toMatchObject({ applications: 2, participants: 2, submitted: 2, teams: 2 });
  expect(rows("kategori").map((r) => [r[0], r[1]]).sort()).toEqual([["Programcı", 1], ["Tasarımcı", 1]]);
  expect(rows("tekrar-basvuru").map((r) => r[1])).toEqual([1, 1, 1]);
  expect(rows("sonuclar").map((r) => r[3])).toEqual([90, 80]);
  expect((await getEventReports(db, organizer, event.id, { category: "designer", grade: 2 })).headline.applications).toBe(1);
  expect((await getEventReports(db, organizer, event.id, { grade: 3 })).headline.applications).toBe(0);
  const outsider = await roleActor(db, earlier.id, "organizer");
  for (const actor of [outsider, teams[0].actor, await roleActor(db, event.id, "jury")]) await expect(getEventReports(db, actor, event.id)).rejects.toMatchObject({ code: "FORBIDDEN" });

  const names = async (actor: typeof organizer) => (await compareEvents(db, actor)).rows.map((r) => r[0]);
  expect(await names(organizer)).toEqual([`${event.name} (2027)`]);
  expect(await names(outsider)).toEqual([`${earlier.name} (2026)`]);
  expect(await names(teams[0].actor)).toEqual([]);

  expect(reportCsv(reports.find((r) => r.key === "sonuclar")!)).toContain("1;Yankı Vadisi;Takım 1;90");
  expect((await reportExcel(reports)).subarray(0, 2).toString()).toBe("PK");
  expect((await reportPdf("Rapor", reports)).subarray(0, 5).toString()).toBe("%PDF-");
});

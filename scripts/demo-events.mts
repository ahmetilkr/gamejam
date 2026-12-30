import { and, eq, inArray, isNull, like, or, sql } from "drizzle-orm";
import type { Database } from "../src/db/client";
import * as s from "../src/db/schema";
import { defaultFormFields } from "../src/modules/applications/form-fields";
import type { Actor } from "../src/modules/auth/authorization";
import { CERTIFICATE_TYPES, issueCertificates, saveCertificateTemplate } from "../src/modules/certificates/certificates";
import { setEventStatus } from "../src/modules/events/management";
import type { FileStorage } from "../src/modules/files/storage";
import { releaseFile } from "../src/modules/files/uploads";
import { DEMO_PHOTOS, demoPhoto, playableGame, scene } from "./demo-media.mjs";

// Üç örnek etkinlik (27.23-27.25). Bütün kişiler ve metinler uydurmadır; adresler ayrılmış example.test alanındadır.
// Dolu etkinliğe ikinci kez yazılmaz; yalnızca süresi yaklaşan aşamalar ileri alınır.
export const DEMO_SLUGS = { open: "demo-bahar-jam", running: "demo-kis-jam", archived: "demo-guz-jam-2025" } as const;
type Staff = Record<"admin" | "organizer" | "organizer2" | "instructor" | "assistant" | "jury" | "participant", string>;
type Colors = [sky: string, hill: string, light: string];

const FIRST = ["Ada", "Bora", "Cemre", "Doruk", "Ece", "Fırat", "Gökçe", "Hazal", "Irmak", "İlker", "Kaan", "Lara", "Mert", "Nehir", "Ozan", "Pelin", "Rüzgar", "Selin", "Tuna", "Umay", "Volkan", "Yaren", "Zeynep", "Çınar", "Şule", "Ömer"];
const LAST = ["Aksoy", "Bulut", "Çelik", "Demirci", "Ergin", "Güneş", "Işık", "Kaya", "Öztürk", "Şahin", "Toprak", "Uysal", "Yıldız"];
const nameOf = (n: number) => `${FIRST[n % FIRST.length]} ${LAST[(n * 5 + 3) % LAST.length]}`;
const at = (days: number, hour = 0) => new Date(Date.now() + (days * 24 + hour) * 3_600_000);
const day = (days: number) => at(days).toISOString().slice(0, 10);
const pick = <T,>(list: readonly T[], n: number) => list[n % list.length];

const EVENTS = {
  open: { name: "Demo Bahar Jam", year: 2027, location: "Balıkesir Üniversitesi, Çağış Kampüsü", status: "published" as const, phases: { application: [-5, 25], training: [35, 42], jam: [45, 47], results: [49, 50] },
    description: "Önce iki hafta sonu eğitim, ardından 48 saat boyunca takımınla oyun geliştirme.\nDeneyimin yoksa da başvurabilirsin; eğitimler sıfırdan başlar.", colors: { background: "#0f0835", surface: "#1d1150", text: "#f8f0ff", accent: "#ff9ec4" }, scene: ["#ffd9a8", "#9a3412", "#fff4d6"] as Colors, font: "nunito" },
  running: { name: "Demo Kış Jam", year: 2026, location: "Balıkesir Üniversitesi, Mühendislik Fakültesi", status: "published" as const, phases: { application: [-40, -30], training: [-14, -7], jam: [-3, 10], results: [12, 13] },
    description: "Eğitimler bitti, takımlar oyunlarını geliştiriyor.", colors: { background: "#0f1b2d", surface: "#182841", text: "#eef4ff", accent: "#8fc7ff" }, scene: ["#12233d", "#2f5d8a", "#e8f4ff"] as Colors, font: "grotesk" },
  archived: { name: "Demo Güz Jam 2025", year: 2025, location: "Balıkesir Üniversitesi, Kongre Merkezi", status: "published" as const, phases: { application: [-430, -415], training: [-400, -393], jam: [-390, -388], results: [-387, -386] },
    description: "On beş kişi, beş takım ve bir kelime: Yankı.\nİlk demo yılımızda bütün takımlar oyununu yetiştirdi.", colors: { background: "#1d1326", surface: "#2a1c37", text: "#f8effc", accent: "#f0a6ca" }, scene: ["#2b1838", "#6d3b6f", "#ffd6e8"] as Colors, font: "fraunces" },
};

/** Bahar jam'in 1.1 sürümündeki açık renkleri; ekrandan değiştirilmediyse koyu temayla yenilenir. */
const OLD_OPEN_COLORS = [
  { background: "#fff8ec", surface: "#ffffff", text: "#2a1a12", accent: "#9a3412" },
  { background: "#0d2018", surface: "#163226", text: "#effaf0", accent: "#ff9ec4" },
];

export async function createDemoEvents(db: Database, storage: FileStorage, staff: Staff, departmentIds: string[]) {
  const ids = {} as Record<keyof typeof EVENTS, string>;
  for (const key of ["archived", "running", "open"] as const) {
    ids[key] = await prepareEvent(db, key, staff);
    const [event] = await db.select().from(s.events).where(eq(s.events.id, ids[key]));
    if (event.status === "archived") { await renewGallery(db, storage, ids[key], "archived"); continue; }
    if (await db.$count(s.applications, and(eq(s.applications.eventId, ids[key]), like(s.applications.email, "demo-aday-%")))) {
      await keepOpen(db, ids[key], key);
      if (key === "running") await renewGallery(db, storage, ids[key], key);
      continue;
    }
    // Yarıda kalırsa etkinlik boş kalır, sonraki çalıştırma baştan doldurur.
    await db.transaction(async (transaction) => {
      const tx = transaction as unknown as Database;
      const applicants = await addApplications(tx, ids[key], key, departmentIds, staff);
      if (key === "open") await fillOpen(tx, ids[key], staff, applicants);
      else await fillCompetition(tx, storage, ids[key], key, staff, applicants);
    });
  }
  return ids;
}

/** Eksik bilgileri tamamlar; ekrandan değiştirilmiş açıklama, tema ve tarihe dokunmaz. */
async function prepareEvent(db: Database, key: keyof typeof EVENTS, staff: Staff) {
  const e = EVENTS[key];
  await db.insert(s.events).values({ name: e.name, slug: DEMO_SLUGS[key], year: e.year, status: e.status }).onConflictDoNothing();
  const [event] = await db.select().from(s.events).where(eq(s.events.slug, DEMO_SLUGS[key]));
  const eventId = event.id;
  await removeOldCover(db, eventId);
  if (key === "open") await db.update(s.eventThemes).set({ colors: e.colors }).where(and(eq(s.eventThemes.eventId, eventId), or(...OLD_OPEN_COLORS.map((colors) => sql`${s.eventThemes.colors} = ${JSON.stringify(colors)}::jsonb`))));
  if (event.status === "archived") return eventId;
  await db.update(s.events).set({
    description: event.description ?? e.description, location: event.location ?? e.location, contactEmail: event.contactEmail ?? "demo-jam@example.test",
    rules: event.rules ?? "Oyunu yarışma süresi içinde geliştir.\nBaşkasının çizimini veya sesini kullanırsan kaynağını yaz.\nTakımındaki herkese saygılı davran.",
  }).where(eq(s.events.id, eventId));
  await db.insert(s.eventSettings).values({ eventId, attendanceThresholdPercent: 70, lateAttendancePercent: 50, invitationResponseHours: 72, teamCount: key === "archived" ? 5 : 8, programmersPerTeam: 2, designersPerTeam: 1 }).onConflictDoNothing();
  await db.insert(s.eventQuotas).values([{ eventId, category: "programmer", capacity: 16 }, { eventId, category: "designer", capacity: 8 }]).onConflictDoNothing();
  await db.insert(s.formFields).values(defaultFormFields(eventId)).onConflictDoNothing();
  await db.insert(s.eventThemes).values({ eventId, colors: e.colors, fontFamily: e.font }).onConflictDoNothing();
  await db.insert(s.eventPhases).values((Object.entries(e.phases) as [keyof typeof e.phases, number[]][]).map(([type, [start, end]]) => ({ eventId, type, startsAt: at(start), endsAt: at(end) }))).onConflictDoNothing();
  if (!(await db.$count(s.eventFaqs, eq(s.eventFaqs.eventId, eventId)))) await db.insert(s.eventFaqs).values([
    { eventId, question: "Hiç oyun yapmadım, başvurabilir miyim?", answer: "Evet. Eğitimler temelden başlıyor.", position: 0 }, { eventId, question: "Takımımı kendim seçebilir miyim?", answer: "Takımlar kura ile oluşur; programcı ve tasarımcı dengesi gözetilir.", position: 1 },
    { eventId, question: "Bilgisayar getirmem gerekiyor mu?", answer: "Varsa getir. Yoksa başvurunda yaz, ödünç bilgisayar ayırırız.", position: 2 },
  ]);
  const roles = [[staff.organizer, "organizer"], [staff.organizer2, "organizer"], [staff.instructor, "instructor"], [staff.assistant, "assistant_instructor"], [staff.jury, "jury"]] as const;
  await db.insert(s.eventRoles).values(roles.map(([userId, role]) => ({ eventId, userId, role }))).onConflictDoNothing();
  return eventId;
}

/** Eski sürümlerin ürettiği kapağı kaldırır; kapaksız etkinlikte mevsimin sahnesi görünür. Elle yüklenen kapağa dokunmaz. */
async function removeOldCover(db: Database, eventId: string) {
  await db.transaction(async (tx) => {
    const old = await tx.select({ id: s.files.id }).from(s.files).where(and(eq(s.files.eventId, eventId), eq(s.files.purpose, "theme_image"), inArray(s.files.originalName, ["kapak.webp", "mevsim.webp"]), isNull(s.files.uploadedBy)));
    for (const { id } of old) {
      await tx.update(s.eventThemes).set({ coverFileId: null }).where(and(eq(s.eventThemes.eventId, eventId), eq(s.eventThemes.coverFileId, id)));
      // Arşiv, temanın arşivlendiği andaki kopyasını gösterir.
      await tx.update(s.eventArchives).set({ themeSnapshot: sql`jsonb_set(${s.eventArchives.themeSnapshot}, '{coverFileId}', 'null')` }).where(and(eq(s.eventArchives.eventId, eventId), sql`${s.eventArchives.themeSnapshot}->>'coverFileId' = ${id}`));
      await releaseFile(tx, id);
    }
  });
}

/** Süren aşama iki günden az kaldıysa ileri alınır; demo açıldığında süresi geçmiş olmaz. */
async function keepOpen(db: Database, eventId: string, key: "open" | "running" | "archived") {
  const type = key === "open" ? "application" : "jam";
  const shift = sql`greatest(interval '0', now() + interval '10 days' - (select p.ends_at from event_phases p where p.event_id = ${eventId} and p.type = ${type}))`;
  const [{ isShort }] = await db.select({ isShort: sql<boolean>`${s.eventPhases.endsAt} < now() + interval '2 days'` }).from(s.eventPhases).where(and(eq(s.eventPhases.eventId, eventId), eq(s.eventPhases.type, type)));
  if (isShort) await db.update(s.eventPhases).set({ endsAt: sql`${s.eventPhases.endsAt} + ${shift}`, startsAt: sql`case when ${s.eventPhases.type} = ${type} then ${s.eventPhases.startsAt} else ${s.eventPhases.startsAt} + ${shift} end` })
    .where(and(eq(s.eventPhases.eventId, eventId), sql`${s.eventPhases.endsAt} > (select p.starts_at from event_phases p where p.event_id = ${eventId} and p.type = ${type})`));
}

async function addApplications(db: Database, eventId: string, key: keyof typeof EVENTS, departmentIds: string[], staff: Staff) {
  const count = { open: 32, running: 36, archived: 24 }[key];
  const base = { open: 0, running: 100, archived: 200 }[key];
  const createdAt = EVENTS[key].phases.application[0];
  return db.insert(s.applications).values(Array.from({ length: count }, (_, i) => {
    // Bahar jam'e başvuranların ilk dördü geçen yıl başvurup seçilememiş kişilerdir.
    const isReturning = key === "open" && i < 4;
    const n = isReturning ? 219 - i : base + i;
    return {
      eventId, fullName: nameOf(n), studentNo: String(209900000 + n), phone: "05000000000", email: `demo-aday-${n}@ogr.example.test`, departmentId: pick(departmentIds, n * 3), gradeYear: 1 + (n % 4), gpa: (2 + ((n * 37) % 200) / 100).toFixed(2),
      category: i % 3 === 2 ? "designer" as const : "programmer" as const, tools: i % 3 === 2 ? "Figma, Blender" : pick(["Unity, C#", "Godot", "Python, Pygame", "Unreal"], i), experience: pick(["İlk oyunumu yapmak istiyorum.", "İki küçük prototip bitirdim.", "Bir bitirme projesinde arayüz çizdim."], i),
      motivation: pick(["Bir takımla baştan sona oyun bitirmek istiyorum.", "Çizimlerimi hareket ederken görmek istiyorum.", "Fikrimi 48 saatte denemek istiyorum."], i + 1), emailVerifiedAt: at(createdAt, i), privacyAcceptedAt: at(createdAt, i), createdAt: at(createdAt, i * 3),
      studentVerifiedAt: at(createdAt + 1, i), studentVerifiedBy: staff.organizer,
    };
  })).returning();
}
type Applicant = Awaited<ReturnType<typeof addApplications>>[number];

async function scoreApplicants(db: Database, eventId: string, staff: Staff, applicants: Applicant[]) {
  if (!(await db.$count(s.selectionCriteria, eq(s.selectionCriteria.eventId, eventId)))) await db.insert(s.selectionCriteria).values([
    { eventId, name: "Motivasyon", minScore: "0", maxScore: "10", weight: "40" }, { eventId, name: "Portföy ve deneyim", minScore: "0", maxScore: "10", weight: "35" }, { eventId, name: "Takım çalışması", minScore: "0", maxScore: "10", weight: "25" },
  ]);
  const criteria = await db.select().from(s.selectionCriteria).where(eq(s.selectionCriteria.eventId, eventId));
  const reviews = await db.insert(s.applicationReviews).values(applicants.map((a) => ({ eventId, applicationId: a.id, reviewerId: staff.organizer }))).returning();
  await db.insert(s.applicationScores).values(reviews.flatMap((r, i) => criteria.map((c, j) => {
    const [min, max] = [Number(c.minScore), Number(c.maxScore)];
    return { eventId, reviewId: r.id, criterionId: c.id, score: (min + (max - min) * (0.4 + ((i * 7 + j * 3) % 12) / 20)).toFixed(2) };
  })));
}

async function fillOpen(db: Database, eventId: string, staff: Staff, applicants: Applicant[]) {
  await scoreApplicants(db, eventId, staff, applicants.slice(0, 18));
  await db.update(s.applications).set({ status: "under_review" }).where(inArray(s.applications.id, applicants.slice(0, 18).map((a) => a.id)));
  const [sponsor] = await db.insert(s.sponsors).values({ eventId, name: "Örnek Oyun Stüdyosu", category: "Ana sponsor", url: "https://studyo.example.test" }).returning();
  await db.insert(s.sponsorSupports).values({ sponsorId: sponsor.id, kind: "cash", description: "Etkinlik desteği", value: "25000" });
}

const GAMES = {
  running: [["Buz Çatlağı", "Bulmaca"], ["Son Vapur", "Macera"], ["Kar Küresi", "Platform"]],
  archived: [["Yankı Vadisi", "Platform"], ["Sessiz Radyo", "Bulmaca"], ["Geri Dönen Taş", "Aksiyon"], ["Boş Sinema", "Macera"], ["Kuyudaki Ses", "Gerilim"]],
} as const;
const TEAM_NAMES = ["Pembe Kask", "Gece Vardiyası", "Üç Buçuk Piksel", "Kayıp Asset", "Sıfır Hata", "Çay Molası", "Kırmızı Ekran", "Son Commit"];

async function fillCompetition(db: Database, storage: FileStorage, eventId: string, key: "running" | "archived", staff: Staff, applicants: Applicant[]) {
  const isArchived = key === "archived";
  const e = EVENTS[key];
  const [trainingStart] = e.phases.training;
  const [jamStart, jamEnd] = e.phases.jam;
  const teamCount = isArchived ? 5 : 8;
  await scoreApplicants(db, eventId, staff, applicants);
  const programmers = applicants.filter((a) => a.category === "programmer").slice(0, teamCount * 2);
  const designers = applicants.filter((a) => a.category === "designer").slice(0, teamCount);
  const accepted = [...programmers, ...designers];
  const acceptedIds = accepted.map((a) => a.id);
  await db.update(s.applications).set({ status: "rejected" }).where(eq(s.applications.eventId, eventId));
  await db.update(s.applications).set({ status: "selected" }).where(inArray(s.applications.id, acceptedIds));
  await db.insert(s.selectionDecisions).values(applicants.map((a, i) => ({ applicationId: a.id, outcome: acceptedIds.includes(a.id) ? "selected" as const : "rejected" as const, rank: i + 1, decidedBy: staff.organizer, createdAt: at(e.phases.application[1] + 1) })));
  await db.insert(s.invitations).values(accepted.map((a) => ({ applicationId: a.id, status: "accepted" as const, holdsSeat: true, expiresAt: at(e.phases.application[1] + 4), respondedAt: at(e.phases.application[1] + 2) })));
  for (const [category, list] of [["programmer", programmers], ["designer", designers]] as const) await db.update(s.eventQuotas).set({ filled: list.length }).where(and(eq(s.eventQuotas.eventId, eventId), eq(s.eventQuotas.category, category)));

  // İlk kabul edilen kişi giriş yapılabilen demo katılımcısıdır; diğerlerinin şifresi yoktur.
  const newUsers = await db.insert(s.users).values(accepted.slice(1).map((a) => ({ email: a.email.replace("ogr.", ""), fullName: a.fullName }))).returning();
  const people = [staff.participant, ...newUsers.map((u) => u.id)];
  const members = await db.insert(s.participants).values(accepted.map((a, i) => ({ eventId, userId: people[i], applicationId: a.id, category: a.category }))).returning();
  await db.insert(s.eventRoles).values(people.map((userId) => ({ eventId, userId, role: "participant" as const }))).onConflictDoNothing();

  // Eğitimler, yoklama ve hakediş
  const trainings = await db.insert(s.trainings).values([["Oyun motoruna giriş", "Sahne, nesne ve betik kavramları."], ["Görsel dil ve arayüz", "Renk, okunurluk ve hareket."], ["Ses ve son rötuş", "Oyuna his veren küçük dokunuşlar."]].map(([title, description]) => ({ eventId, title, description }))).returning();
  await db.insert(s.trainingStaff).values(trainings.flatMap((t, i) => [{ trainingId: t.id, userId: staff.instructor, role: "instructor" as const }, ...(i === 0 ? [{ trainingId: t.id, userId: staff.assistant, role: "assistant_instructor" as const }] : [])]));
  await db.insert(s.trainingMaterials).values([{ trainingId: trainings[0].id, type: "link" as const, title: "Godot belgeleri", url: "https://docs.godotengine.org" }, { trainingId: trainings[1].id, type: "note" as const, title: "Kontrast notu", body: "Metin ile zemin arasındaki fark, oyunun ilk saniyesinde anlaşılmalı." }]);
  const sessions = await db.insert(s.trainingSessions).values(trainings.flatMap((t, i) => [0, 1].map((n) => ({ eventId, trainingId: t.id, startsAt: at(trainingStart + i * 2 + n, n), plannedMinutes: 120, location: "Bilgisayar Laboratuvarı 1" })))).returning();
  await db.insert(s.attendanceRecords).values(sessions.flatMap((x, i) => members.map((m, j) => ({ eventId, sessionId: x.id, participantId: m.id, method: "qr" as const, status: (["present", "late", "excused", "absent"] as const)[(i * 5 + j * 3) % 17 < 13 ? 0 : (i * 5 + j * 3) % 17 - 13] }))));
  await db.insert(s.payRates).values([[staff.instructor, "instructor", "600"], [staff.assistant, "assistant_instructor", "300"]].map(([userId, role, unitRate]) => ({ eventId, userId, role: role as "instructor", unitRate, validFrom: at(trainingStart - 5) })));
  const logs = await db.insert(s.workLogs).values(sessions.map((x) => ({ sessionId: x.id, userId: staff.instructor, plannedMinutes: 120, actualMinutes: 120, approvedBy: staff.organizer, approvedAt: at(trainingStart + 7) }))).returning();
  await db.insert(s.earnings).values(logs.map((l, i) => ({ workLogId: l.id, approvedMinutes: 120, unit: "hour" as const, unitRate: "600", amount: "1200", ...(isArchived || i < 3 ? { status: "paid" as const, paidAt: at(trainingStart + 9) } : { status: "approved" as const }) })));
  const [question] = await db.insert(s.trainingQuestions).values({ trainingId: trainings[0].id, participantId: members[1].id, body: "Sahneler arasında puanı nasıl taşırım?" }).returning();
  await db.insert(s.trainingAnswers).values({ questionId: question.id, authorId: staff.instructor, body: "Tek bir oyun durumu nesnesi tut; derste yazdığımız örneğe bak." });
  await db.insert(s.trainingFeedback).values(members.slice(0, 9).map((m, i) => ({ trainingId: trainings[i % 3].id, participantId: m.id, rating: 4 + (i % 2) })));

  // Takımlar
  const teams = await db.insert(s.teams).values(TEAM_NAMES.slice(0, teamCount).map((name, i) => ({ eventId, name, slug: `takim-${i + 1}`, profile: "Kısa oyunlar, büyük fikirler." }))).returning();
  const byTeam = teams.map((_, i) => [members[i * 2], members[i * 2 + 1], members[teamCount * 2 + i]]);
  await db.insert(s.teamMembers).values(byTeam.flatMap((list, i) => list.map((m) => ({ eventId, teamId: teams[i].id, participantId: m.id, joinedAt: at(jamStart - 1) }))));
  await db.insert(s.jamTopics).values({ eventId, topic: isArchived ? "Yankı" : "İnce buz", revealAt: at(jamStart) });
  await db.insert(s.teamTasks).values(teams.slice(0, 4).flatMap((t, i) => [{ teamId: t.id, title: "Oynanış prototipi", assigneeId: byTeam[i][0].id, status: "done" as const }, { teamId: t.id, title: "Giriş ekranı", assigneeId: byTeam[i][2].id, status: isArchived ? "done" as const : "in_progress" as const }, { teamId: t.id, title: "Ses efektleri", status: isArchived ? "done" as const : "todo" as const }]));
  await db.insert(s.devlogs).values(teams.slice(0, 3).map((t, i) => ({ teamId: t.id, authorId: byTeam[i][0].userId, body: pick(["Karakter artık zıplıyor. Yere inmesi yarına kaldı.", "Renk paletini seçtik, sahne çok daha okunur.", "İlk oynanabilir sürüm hazır."], i), createdAt: at(jamStart, 6 + i) })));

  // Oyunlar: süren yarışmada üç takım teslim etti, arşivde hepsi yayında
  const list = GAMES[key];
  const games: (typeof s.games.$inferSelect)[] = [];
  for (const [i, [name, genre]] of list.entries()) {
    const uploadedBy = byTeam[i][0].userId;
    const colors: Colors = [pick(["#14213d", "#3a1f4a", "#0f3b3a", "#3d1f16", "#1f2a44"], i), pick(["#3f6c9a", "#8d4f86", "#2f7f73", "#a3552e", "#6b7fb8"], i), pick(["#fcd37a", "#ffd0e6", "#d9ffe8", "#ffe1b8", "#e3ebff"], i)];
    const [game] = await db.insert(s.games).values({
      eventId, teamId: teams[i].id, name, slug: `demo-${key === "archived" ? "guz" : "kis"}-${i + 1}`, genre, engine: pick(["Godot", "Unity", "Phaser"], i), technologies: [pick(["GDScript", "C#", "JavaScript"], i)], description: "Düşen ışıkları süre bitmeden topla. Her ışık bir sonrakini hızlandırır.", howToPlay: "Sol ve sağ ok tuşları. Telefonda parmağını kaydır.",
      coverFileId: await scene(db, storage, { purpose: "game_image", eventId, name: "kapak", colors, seed: i + 3, uploadedBy }), ...(isArchived ? { status: "published" as const, publishedBy: staff.organizer } : { status: "submitted" as const }),
    }).returning();
    await db.insert(s.gameVersions).values({ gameId: game.id, versionNo: 1, fileId: await playableGame(db, storage, { eventId, title: name, colors, uploadedBy }), submittedBy: uploadedBy, submittedAt: at(isArchived ? jamEnd : jamStart, isArchived ? -3 : 12), isHtml5: true, html5Root: "", isFinal: true });
    await db.insert(s.gameCredits).values(byTeam[i].map((m, j) => ({ gameId: game.id, participantId: m.id, contribution: pick(["Oynanış", "Bölüm tasarımı", "Çizim ve arayüz"], j) })));
    games.push(game);
  }

  // Jüri kriterleri, sponsor, bütçe, kaynaklar, duyuru, medya
  const criteria = await db.insert(s.juryCriteria).values([["Oynanış", "35"], ["Temaya uygunluk", "25"], ["Görsel ve ses", "25"], ["Teknik", "15"]].map(([name, weight]) => ({ eventId, name, weight, minScore: "0", maxScore: "10" }))).returning();
  const sponsors = await db.insert(s.sponsors).values([{ eventId, name: "Örnek Oyun Stüdyosu", category: "Ana sponsor", url: "https://studyo.example.test" }, { eventId, name: "Demo Kahvecisi", category: "İkram" }]).returning();
  await db.insert(s.sponsorSupports).values([{ sponsorId: sponsors[0].id, kind: "cash", description: "Etkinlik desteği", value: "30000" }, { sponsorId: sponsors[1].id, kind: "in_kind", description: "Kahve ve sandviç", value: "6000" }]);
  const categories = await db.insert(s.budgetCategories).values([{ eventId, name: "Baskı ve tanıtım", direction: "expense" }, { eventId, name: "Ödüller", direction: "expense" }]).returning();
  await db.insert(s.budgetEntries).values([{ categoryId: categories[0].id, description: "Afiş ve yaka kartı", plannedAmount: "3000", actualAmount: "2750", entryDate: day(trainingStart) }, { categoryId: categories[1].id, description: "Ödül hediye kartları", plannedAmount: "9000", ...(isArchived && { actualAmount: "9000" }), entryDate: day(jamEnd) }]);
  await db.insert(s.mealPlans).values([{ eventId, mealDate: day(jamStart), meal: "dinner", headcount: teamCount * 3, cost: "4800" }, { eventId, mealDate: day(jamStart + 1), meal: "lunch", headcount: teamCount * 3, cost: "4800" }]);
  const [laptop] = await db.insert(s.equipment).values([{ eventId, name: "Dizüstü bilgisayar", quantity: 6 }, { eventId, name: "Çizim tableti", quantity: 3 }]).returning();
  await db.insert(s.allocations).values({ eventId, teamId: teams[0].id, equipmentId: laptop.id, quantity: 2, startsAt: at(jamStart), endsAt: at(jamEnd) });
  await db.insert(s.organizerTasks).values([{ eventId, title: "Yaka kartlarını bastır", assigneeId: staff.organizer, status: "done" }, { eventId, title: "Salonun anahtarını teslim et", assigneeId: staff.organizer2, status: isArchived ? "done" : "todo", dueAt: at(jamEnd) }]);
  const [announcement] = await db.insert(s.announcements).values({ eventId, title: isArchived ? "Sonuçlar açıklandı" : "Yarışma başladı", body: isArchived ? "Bütün takımlara teşekkürler. Oyunlar etkinlik sayfasında." : "Tema açıklandı. Sorun yaşarsan takım sayfandan destek iste.", publishAt: at(isArchived ? jamEnd + 2 : jamStart), createdBy: staff.organizer }).returning();
  await db.insert(s.announcementRoles).values((["participant", "instructor", "assistant_instructor", "jury"] as const).map((role) => ({ announcementId: announcement.id, role })));
  await addGallery(db, storage, eventId, key, staff.organizer);
  if (!isArchived) {
    const [request] = await db.insert(s.supportRequests).values({ teamId: teams[1].id, subject: "Web çıktısı açılmıyor", status: "open" }).returning();
    await db.insert(s.supportMessages).values({ requestId: request.id, authorId: byTeam[1][0].userId, body: "Tarayıcıda siyah ekran görüyoruz." });
    return;
  }

  // Sonuçlar, oylar, belgeler ve arşiv
  const totals = games.map((game, i) => ({ eventId, gameId: game.id, rank: i + 1, finalScore: (90 - i * 6.5).toFixed(4) }));
  for (const [i, game] of games.entries()) {
    const [evaluation] = await db.insert(s.juryEvaluations).values({ eventId, gameId: game.id, jurorId: staff.jury, status: "submitted", feedback: "Fikir net, ilk bir dakikada anlaşılıyor.", submittedAt: at(jamEnd + 1) }).returning();
    await db.insert(s.juryScores).values(criteria.map((c) => ({ eventId, evaluationId: evaluation.id, criterionId: c.id, score: ((90 - i * 6.5) / 10).toFixed(2) })));
  }
  await db.insert(s.eventResults).values(totals);
  const awardCategories = await db.insert(s.awardCategories).values(["En İyi Oyun", "En İyi Görsel Tasarım"].map((name) => ({ eventId, name }))).returning();
  await db.insert(s.awards).values([{ eventId, categoryId: awardCategories[0].id, gameId: games[0].id, rank: 1 }, { eventId, categoryId: awardCategories[0].id, gameId: games[1].id, rank: 2 }, { eventId, categoryId: awardCategories[1].id, gameId: games[3].id, rank: 1 }]);
  await db.insert(s.publicVotes).values(people.map((userId, i) => ({ eventId, gameId: games[(byTeam.findIndex((t) => t.some((m) => m.userId === userId)) + 1 + (i % 2)) % games.length].id, voterKey: `user:${userId}`, voterUserId: userId })));
  await db.update(s.eventSettings).set({ resultsAnnouncedAt: at(jamEnd + 2) }).where(eq(s.eventSettings.eventId, eventId));
  const admin: Actor = { userId: staff.admin, sessionId: "", fullName: "Demo", email: "", isSystemAdmin: true, mustChangePassword: false, mustEnableTwoFactor: false, roles: [] };
  for (const type of ["participation", "award"] as const) {
    await saveCertificateTemplate(db, admin, eventId, type, { design: { ...CERTIFICATE_TYPES[type].design, signerName: "Ekin Organizatör", signerTitle: "Etkinlik sorumlusu" }, conditions: {} });
    await issueCertificates(db, admin, eventId, type);
  }
  await setEventStatus(db, admin, eventId, "archived");
}

/** Günün belli saatinde çekilmiş sayılan sekiz fotoğraf yarışmanın iki gününe yayılır; galeride gece ve gündüz görünür. */
async function addGallery(db: Database, storage: FileStorage, eventId: string, key: "running" | "archived", organizerId: string) {
  const photos = DEMO_PHOTOS.filter((p) => p.event === key);
  const [jam] = await db.select().from(s.eventPhases).where(and(eq(s.eventPhases.eventId, eventId), eq(s.eventPhases.type, "jam")));
  const members = await db.select({ userId: s.participants.userId }).from(s.participants).where(eq(s.participants.eventId, eventId));
  const [album] = await db.select().from(s.albums).where(and(eq(s.albums.eventId, eventId), eq(s.albums.title, "Yarışma günleri")));
  const albumId = album?.id ?? (await db.insert(s.albums).values({ eventId, title: "Yarışma günleri", visibility: "public", createdBy: organizerId }).returning())[0].id;
  for (const [i, photo] of photos.entries()) {
    const takenAt = new Date(+nextTime(jam.startsAt, photo.time) + photo.day * 86_400_000);
    if (takenAt > new Date()) continue;
    const authorId = members[i % members.length].userId;
    const [post] = await db.insert(s.mediaPosts).values({ eventId, albumId, authorId, caption: `${photo.caption}\nFotoğraf: ${photo.credit}, CC BY 2.0`, visibility: "public", moderationStatus: photo.isPending ? "pending" : "approved", createdAt: new Date(Math.min(+takenAt + 1_800_000, Date.now())) }).returning();
    await db.insert(s.mediaItems).values({ postId: post.id, altText: photo.alt, takenAt, fileId: await demoPhoto(db, storage, { eventId, name: photo.name, uploadedBy: authorId }) });
    await db.insert(s.mediaLikes).values(members.slice(0, 2 + ((i * 5) % 9)).map(({ userId }) => ({ postId: post.id, userId })));
  }
}

/** Verilen andan sonra İstanbul'da saatin "HH:MM" olduğu ilk an. */
function nextTime(from: Date, time: string) {
  const sameDay = new Date(`${new Date(+from + 3 * 3_600_000).toISOString().slice(0, 10)}T${time}:00+03:00`);
  return sameDay >= from ? sameDay : new Date(+sameDay + 86_400_000);
}

/** 1.2'den önceki çizim kareleri örnek fotoğraflarla değişir; örnek fotoğrafı olan veya kareleri silinmiş etkinliğe dokunmaz. */
async function renewGallery(db: Database, storage: FileStorage, eventId: string, key: "running" | "archived") {
  const old = await db.select({ postId: s.mediaItems.postId, fileId: s.mediaItems.fileId, authorId: s.mediaPosts.authorId }).from(s.mediaItems).innerJoin(s.files, eq(s.files.id, s.mediaItems.fileId)).innerJoin(s.mediaPosts, eq(s.mediaPosts.id, s.mediaItems.postId))
    .where(and(eq(s.mediaPosts.eventId, eventId), eq(s.files.originalName, "kare.webp")));
  if (!old.length) return;
  await db.transaction(async (transaction) => {
    const tx = transaction as unknown as Database;
    const ids = old.map((o) => o.postId);
    await tx.delete(s.mediaItems).where(inArray(s.mediaItems.postId, ids));
    for (const table of [s.mediaLikes, s.mediaComments, s.mediaTags, s.mediaReports] as const) await tx.delete(table).where(inArray(table.postId, ids));
    await tx.delete(s.mediaPosts).where(inArray(s.mediaPosts.id, ids));
    for (const { fileId } of old) await releaseFile(transaction, fileId);
    await addGallery(tx, storage, eventId, key, old[0].authorId);
  });
}

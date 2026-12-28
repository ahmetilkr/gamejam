import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { eq, sql } from "drizzle-orm";
import { createDatabase } from "../src/db/client";
import * as s from "../src/db/schema";
import { createSession } from "../src/modules/auth/sessions";
import { DEMO_SLUGS } from "./demo-events.mjs";

// Ölçümlü performans testi (25.22). Çalışan üretim derlemesine karşı, yalnızca test veritabanıyla kullanılır:
//   npm run test:e2e bittikten sonra: MEASURE_URL=http://localhost:3100 npm run measure
const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith("_test")) throw new Error("Ölçüm yalnızca adı _test ile biten veritabanında çalışır.");
const base = process.env.MEASURE_URL ?? "http://localhost:3100";
const APPLICATIONS = 3000;
const { db, close } = createDatabase(url);

/** 3000 başvurulu, puanlanmış, 300 katılımcılı etkinlik; önceki ölçümden kaldıysa yeniden kullanılır. */
async function prepare(adminId: string) {
  const slug = "olcum-jam";
  const [existing] = await db.select().from(s.events).where(eq(s.events.slug, slug));
  if (existing) return existing.id;
  return db.transaction(async (tx) => {
    const [event] = await tx.insert(s.events).values({ name: "Ölçüm Jam", slug, year: 2027, status: "published" }).returning();
    const eventId = event.id;
    await tx.insert(s.eventSettings).values({ eventId, attendanceThresholdPercent: 70, lateAttendancePercent: 50, invitationResponseHours: 72 });
    const [department] = await tx.select().from(s.departments).limit(1);
    const [criterion] = await tx.insert(s.selectionCriteria).values({ eventId, name: "Genel", minScore: "0", maxScore: "100", weight: "100" }).returning();
    await tx.execute(sql`insert into applications (event_id, full_name, student_no, phone, email, department_id, grade_year, gpa, category, email_verified_at)
      select ${eventId}, 'Ölçüm Adayı ' || i, (3000000000 + i)::text, '05000000000', 'olcum-' || i || '@ogr.example.test', ${department.id}, 1 + i % 4, 2 + (i % 200) / 100.0, (case when i % 3 = 0 then 'designer' else 'programmer' end)::participant_category, now() from generate_series(1, ${APPLICATIONS}::int) i`);
    await tx.execute(sql`insert into application_reviews (event_id, application_id, reviewer_id) select event_id, id, ${adminId} from applications where event_id = ${eventId}`);
    await tx.execute(sql`insert into application_scores (event_id, review_id, criterion_id, score) select event_id, id, ${criterion.id}, 40 + (random() * 60)::int from application_reviews where event_id = ${eventId}`);
    await tx.execute(sql`with u as (insert into users (email, full_name) select 'olcum-kisi-' || i || '@example.test', 'Ölçüm Kişisi ' || i from generate_series(1, 300) i returning id) insert into participants (event_id, user_id, category) select ${eventId}, id, 'programmer' from u`);
    const [training] = await tx.insert(s.trainings).values({ eventId, title: "Ölçüm eğitimi" }).returning();
    await tx.execute(sql`with x as (insert into training_sessions (event_id, training_id, starts_at, planned_minutes) select ${eventId}, ${training.id}, now() - make_interval(days => i), 60 from generate_series(1, 20) i returning id)
      insert into attendance_records (event_id, session_id, participant_id, status, method) select ${eventId}, x.id, p.id, 'present', 'qr' from x cross join participants p where p.event_id = ${eventId}`);
    return eventId;
  });
}

const [admin] = await db.insert(s.users).values({ email: `olcum-${randomUUID().slice(0, 8)}@example.test`, fullName: "Ölçüm Yöneticisi", isSystemAdmin: true }).returning();
const eventId = await prepare(admin.id);
await db.execute(sql`analyze`);
const token = await db.transaction((tx) => createSession(tx, admin.id, { ip: "127.0.0.1", userAgent: "olcum" }));
const cookie = `__Host-session=${token}`;
const [game] = await db.select().from(s.games).where(eq(s.games.slug, "demo-guz-1"));
const pages: [string, string, boolean][] = [
  ["Ana sayfa", "/", false], ["Etkinlik sayfası", `/etkinlik/${DEMO_SLUGS.open}`, false], ["Başvuru formu", `/etkinlik/${DEMO_SLUGS.open}/basvur`, false], ["Arşiv", "/arsiv", false], ["Arşivlenen etkinlik", `/etkinlik/${DEMO_SLUGS.archived}`, false],
  ["Oyun sayfası", `/oyun/${game.slug}`, false], ["Küçültülmüş görsel", `/api/dosyalar/${game.coverFileId}?g=640`, false],
  ["Başvuru listesi (3000 kayıt)", `/etkinlikler/${eventId}/basvurular`, true], ["Başvuru listesi, Türkçe arama", `/etkinlikler/${eventId}/basvurular?ara=${encodeURIComponent("adayı 29")}`, true],
  ["Devam özeti (6000 yoklama)", `/etkinlikler/${eventId}/devam`, true], ["Raporlar (3000 başvuru)", `/etkinlikler/${eventId}/raporlar`, true], ["Kullanıcı listesi", "/yonetim/kullanicilar", true],
];
const CONCURRENCY = 20;
const percentile = (times: number[], p: number) => times.sort((a, b) => a - b)[Math.min(times.length - 1, Math.floor((times.length * p) / 100))];
async function request(path: string, isMember: boolean) {
  const start = performance.now();
  const response = await fetch(base + path, { headers: isMember ? { cookie } : {}, redirect: "manual" });
  const bytes = (await response.arrayBuffer()).byteLength;
  if (response.status !== 200) throw new Error(`${path} ${response.status}`);
  return { ms: performance.now() - start, bytes };
}
const rows = [];
for (const [name, path, isMember] of pages) {
  for (let i = 0; i < 3; i++) await request(path, isMember); // ısınma
  const single: number[] = [];
  let bytes = 0;
  for (let i = 0; i < 20; i++) { const r = await request(path, isMember); single.push(r.ms); bytes = r.bytes; }
  const loaded: number[] = [];
  const start = performance.now();
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => { while (performance.now() - start < 2500) loaded.push((await request(path, isMember)).ms); }));
  const seconds = (performance.now() - start) / 1000;
  rows.push({ sayfa: name, tekP50: Math.round(percentile(single, 50)), tekP95: Math.round(percentile(single, 95)), yukP50: Math.round(percentile(loaded, 50)), yukP95: Math.round(percentile(loaded, 95)), istekSaniye: Math.round(loaded.length / seconds), kb: Math.round(bytes / 1024) });
}
console.table(rows);
mkdirSync("docs/raporlar", { recursive: true });
writeFileSync("docs/raporlar/performans.json", `${JSON.stringify({ tarih: new Date().toISOString(), esZamanliIstemci: CONCURRENCY, sonuclar: rows }, null, 2)}\n`);
await close();

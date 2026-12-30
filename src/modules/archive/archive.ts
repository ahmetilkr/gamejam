import { and, desc, eq, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { eventArchives, events, eventThemes, type ArchiveSummary } from "@/db/schema";
import { calculateAttendance } from "../attendance/attendance";
import { DEFAULT_COLORS } from "../events/theme-options";
import { getResults } from "../jury/results";

/** Yalnızca herkese açık bilgiler seçilir. Ayrılan katılımcı, yayınlanmamış oyun ve açıklanmamış sonuç alınmaz. */
async function buildSummary(db: Database | Transaction, eventId: string): Promise<ArchiveSummary> {
  const { rows: [data] } = await db.execute<Omit<ArchiveSummary, "results" | "stats"> & { stats: Omit<ArchiveSummary["stats"], "attendanceRate"> }>(sql`
    select e.name, e.year, e.location, e.description,
      coalesce((select json_agg(json_build_object('type', p.type, 'startsAt', p.starts_at, 'endsAt', p.ends_at) order by p.starts_at) from event_phases p where p.event_id = e.id), '[]') as phases,
      ${people(sql`r.role = 'organizer'`)} as organizers, ${people(sql`r.role in ('instructor', 'assistant_instructor')`)} as instructors, ${people(sql`r.role = 'jury'`)} as jury,
      coalesce((select json_agg(json_build_object('name', s.name, 'category', s.category, 'url', s.url, 'logoFileId', s.logo_file_id) order by s.category, s.name) from sponsors s where s.event_id = e.id), '[]') as sponsors,
      coalesce((select json_agg(json_build_object('title', t.title,
        'instructors', coalesce((select json_agg(u.full_name order by f.role, u.full_name) from training_staff f join users u on u.id = f.user_id where f.training_id = t.id), '[]'),
        'sessions', coalesce((select json_agg(json_build_object('startsAt', s.starts_at, 'minutes', s.planned_minutes) order by s.starts_at) from training_sessions s where s.training_id = t.id and s.cancelled_at is null), '[]')
      ) order by (select min(s.starts_at) from training_sessions s where s.training_id = t.id), t.title) from trainings t where t.event_id = e.id), '[]') as trainings,
      (select j.topic from jam_topics j where j.event_id = e.id and j.reveal_at <= now()) as topic,
      coalesce((select json_agg(json_build_object('name', t.name, 'members', coalesce((select json_agg(u.full_name order by u.full_name) from team_members m join participants p on p.id = m.participant_id join users u on u.id = p.user_id
        where m.team_id = t.id and m.left_at is null and p.status = 'active'), '[]')) order by length(t.name), t.name) from teams t where t.event_id = e.id), '[]') as teams,
      coalesce((select json_agg(json_build_object('id', g.id, 'slug', g.slug, 'name', g.name, 'team', t.name, 'genre', g.genre, 'coverFileId', g.cover_file_id) order by g.name)
        from games g join teams t on t.id = g.team_id where g.event_id = e.id and g.status = 'published'), '[]') as games,
      json_build_object(
        'applications', (select count(*) from applications a where a.event_id = e.id and a.email_verified_at is not null),
        'participants', (select count(*) from participants p where p.event_id = e.id and p.status = 'active'),
        'teams', (select count(*) from teams t where t.event_id = e.id), 'games', (select count(*) from games g where g.event_id = e.id and g.status = 'published'),
        'trainingHours', (select coalesce(round(sum(s.planned_minutes) / 60.0, 1), 0) from training_sessions s where s.event_id = e.id and s.cancelled_at is null)
      ) as stats
    from events e where e.id = ${eventId}`);
  const results = await getResults(db as Database, null, eventId);
  const rates = (await calculateAttendance(db, eventId)).flatMap((r) => (r.isActive && r.rate !== null ? [r.rate] : []));
  return {
    ...data, stats: { ...data.stats, attendanceRate: rates.length ? Math.round((rates.reduce((a, b) => a + b, 0) / rates.length) * 10) / 10 : null },
    results: results && results.ranking.length > 0 ? {
      ranking: results.ranking.map((r) => ({ rank: r.rank, name: r.name, team: r.team, score: Number(r.finalScore) })),
      awards: results.awards.map((a) => ({ category: a.category, rank: a.rank, name: a.name, team: a.team })), favourites: results.favourites.map((f) => f.name),
    } : null,
  };
}
const people = (role: ReturnType<typeof sql>) => sql`coalesce((select json_agg(x.full_name order by x.full_name) from (select distinct u.full_name from event_roles r join users u on u.id = r.user_id where r.event_id = e.id and r.revoked_at is null and ${role}) x), '[]')`;

/** Etkinlik arşivlenirken aynı transaction'da çağrılır. Arşivden çıkarılıp yeniden arşivlenirse özet yenilenir. */
export async function saveArchive(tx: Transaction, eventId: string) {
  const summary = await buildSummary(tx, eventId);
  const [theme] = await tx.select({ colors: eventThemes.colors, fontFamily: eventThemes.fontFamily, logoFileId: eventThemes.logoFileId, coverFileId: eventThemes.coverFileId, backgroundFileId: eventThemes.backgroundFileId })
    .from(eventThemes).where(eq(eventThemes.eventId, eventId));
  // Seçilmemiş renkler de yazılır; sitenin varsayılanı sonra değişse bile arşiv aynı görünür.
  const themeSnapshot = { ...(theme ?? { fontFamily: null, logoFileId: null, coverFileId: null, backgroundFileId: null }), colors: { ...DEFAULT_COLORS, ...theme?.colors } };
  const values = { summary, themeSnapshot, archivedAt: new Date() };
  await tx.insert(eventArchives).values({ eventId, ...values }).onConflictDoUpdate({ target: eventArchives.eventId, set: values });
}
/** Yetkiyi (etkinlik sayfasının görünürlüğü) çağıran sayfa denetler. */
export const getArchive = async (db: Database, eventId: string) => (await db.select().from(eventArchives).where(eq(eventArchives.eventId, eventId)))[0] ?? null;

export const ARCHIVE_PER_PAGE = 12;
const listed = and(eq(events.visibility, "public"), eq(events.status, "archived"));
/** Genel arşiv: yalnızca herkese açık etkinlikler. Etkinlik, tema, oyun ve takım adında arar. */
export async function listArchive(db: Database, filter: { query?: string; year?: number; page: number }) {
  const pattern = `%${(filter.query ?? "").replace(/[\\%_]/g, "\\$&")}%`;
  const matches = (value: ReturnType<typeof sql>) => sql`lower(${value} collate "tr-x-icu") like lower(${pattern} collate "tr-x-icu")`;
  const where = and(listed, filter.year ? eq(events.year, filter.year) : undefined, filter.query ? sql`(${matches(sql`${eventArchives.summary}->>'name'`)} or ${matches(sql`coalesce(${eventArchives.summary}->>'topic', '')`)}
    or exists (select 1 from jsonb_array_elements(${eventArchives.summary}->'games') g where ${matches(sql`g->>'name'`)} or ${matches(sql`g->>'team'`)}))` : undefined);
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(eventArchives).innerJoin(events, eq(events.id, eventArchives.eventId)).where(where);
  const pageCount = Math.max(1, Math.ceil(total / ARCHIVE_PER_PAGE));
  const page = Math.min(Math.max(1, filter.page), pageCount);
  const [rows, years] = await Promise.all([
    db.select({ id: events.id, slug: events.slug, summary: eventArchives.summary, theme: eventArchives.themeSnapshot }).from(eventArchives).innerJoin(events, eq(events.id, eventArchives.eventId)).where(where)
      .orderBy(desc(events.year), desc(eventArchives.archivedAt)).limit(ARCHIVE_PER_PAGE).offset((page - 1) * ARCHIVE_PER_PAGE),
    db.selectDistinct({ year: events.year }).from(events).innerJoin(eventArchives, eq(eventArchives.eventId, events.id)).where(listed).orderBy(desc(events.year)),
  ]);
  return { rows, total, page, pageCount, years: years.map((y) => y.year) };
}

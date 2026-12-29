import { sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { APPLICATION_STATUS_LABELS, CATEGORY_LABELS, DIRECTION_LABELS, GAME_STATUS_LABELS, gradeLabel, INVITATION_STATUS_LABELS } from "@/lib/labels";
import { calculateAttendance } from "../attendance/attendance";
import { authorize, can, type Actor } from "../auth/authorization";
import { getJuryProgress } from "../jury/evaluations";
import { getResults } from "../jury/results";
import { getPayroll } from "../payroll/payroll";
import { getBudget } from "../resources/budget";

export type Cell = string | number | null;
/** Bütün raporlar aynı biçimdedir; ekran, CSV, Excel ve PDF aynı veriden çizilir. */
export type Report = {
  key: string; title: string; columns: { label: string; unit?: "money" | "percent" | "hours" }[]; rows: Cell[][];
  /** Çubukla gösterilecek sayı sütunu. */
  chart?: number; note?: string;
};
export type ReportFilter = { category?: "programmer" | "designer"; grade?: number; faculty?: string };
const col = (label: string, unit?: Report["columns"][number]["unit"]) => ({ label, unit });
const round = (n: number, digits = 1) => Math.round(n * 10 ** digits) / 10 ** digits;
const percent = (part: number, whole: number) => (whole ? round((part / whole) * 100) : null);

/** Süzgeç başvuru raporlarına uygulanır; diğer raporlar etkinliğin tamamını gösterir. */
export async function getEventReports(db: Database, actor: Actor, eventId: string, filter: ReportFilter = {}) {
  for (const permission of ["event.manage", "payroll.manage", "competition.manage", "applications.review"] as const) authorize(actor, permission, { eventId });
  const from = sql`from applications a join departments d on d.id = a.department_id join faculties f on f.id = d.faculty_id where a.event_id = ${eventId} and a.email_verified_at is not null
    ${filter.category ? sql`and a.category = ${filter.category}` : sql``} ${filter.grade === undefined ? sql`` : sql`and a.grade_year = ${filter.grade}`} ${filter.faculty ? sql`and f.name = ${filter.faculty}` : sql``}`;
  const grouped = async (key: ReturnType<typeof sql>) => (await db.execute<{ key: string; total: number; accepted: number }>(sql`
    select ${key} as key, count(*)::int as total, count(*) filter (where exists (select 1 from participants p where p.application_id = a.id))::int as accepted ${from} group by 1 order by 2 desc, 1`)).rows;
  const [byStatus, byDay, byCategory, byGrade, byFaculty, byDepartment, { rows: [repeat] }, { rows: invited }, { rows: faculties }, attendance, { rows: sessions }, { rows: training }, payroll, { rows: teams }, jury, results, budget] = await Promise.all([
    grouped(sql`a.status::text`), grouped(sql`to_char(a.created_at at time zone 'Europe/Istanbul', 'YYYY-MM-DD')`), grouped(sql`a.category::text`), grouped(sql`a.grade_year::text`), grouped(sql`f.name`), grouped(sql`d.name`),
    db.execute<{ total: number; repeated: number; rejected: number }>(sql`select count(*)::int as total, count(*) filter (where ${earlier(sql`true`)})::int as repeated, count(*) filter (where ${earlier(sql`p.status = 'rejected'`)})::int as rejected ${from}`),
    db.execute<{ status: string; total: number }>(sql`select i.status::text as status, count(*)::int as total from invitations i join applications a on a.id = i.application_id where a.event_id = ${eventId} group by 1 order by 2 desc`),
    db.execute<{ name: string }>(sql`select distinct f.name from applications a join departments d on d.id = a.department_id join faculties f on f.id = d.faculty_id where a.event_id = ${eventId} and a.email_verified_at is not null order by 1`),
    calculateAttendance(db, eventId),
    db.execute<{ title: string; day: string; came: number; late: number; excused: number; absent: number }>(sql`
      select t.title, to_char(s.starts_at at time zone 'Europe/Istanbul', 'DD.MM.YYYY HH24:MI') as day, count(*) filter (where r.status = 'present')::int as came, count(*) filter (where r.status = 'late')::int as late,
        count(*) filter (where r.status = 'excused')::int as excused, count(*) filter (where r.status = 'absent')::int as absent
      from training_sessions s join trainings t on t.id = s.training_id join attendance_records r on r.session_id = s.id where s.event_id = ${eventId} and s.cancelled_at is null group by s.id, t.title order by s.starts_at`),
    db.execute<{ title: string; sessions: number; planned: number; approved: number }>(sql`
      select t.title, count(s.id)::int as sessions, coalesce(sum(s.planned_minutes), 0)::int as planned, coalesce(sum((select max(e.approved_minutes + coalesce((select sum(x.minutes_delta) from earning_adjustments x where x.earning_id = e.id), 0))
        from work_logs w join earnings e on e.work_log_id = w.id where w.session_id = s.id)), 0)::int as approved
      from trainings t left join training_sessions s on s.training_id = t.id and s.cancelled_at is null where t.event_id = ${eventId} group by t.id order by t.title`),
    getPayroll(db, actor, eventId),
    db.execute<{ team: string; game: string | null; status: keyof typeof GAME_STATUS_LABELS | null; versions: number; last: string | null }>(sql`
      select t.name as team, g.name as game, g.status, (select count(*) from game_versions v where v.game_id = g.id)::int as versions,
        (select to_char(max(v.submitted_at) at time zone 'Europe/Istanbul', 'DD.MM.YYYY HH24:MI') from game_versions v where v.game_id = g.id) as last
      from teams t left join games g on g.team_id = t.id where t.event_id = ${eventId} order by length(t.name), t.name`),
    getJuryProgress(db, actor, eventId), getResults(db, actor, eventId), getBudget(db, actor, eventId),
  ]);
  const active = attendance.filter((a) => a.isActive);
  const rates = active.flatMap((a) => (a.rate === null ? [] : [a.rate]));
  const breakdown = (key: string, title: string, label: string, rows: { key: string; total: number; accepted: number }[], name = (k: string) => k): Report =>
    ({ key, title, columns: [col(label), col("Başvuru"), col("Katılımcı"), col("Kabul oranı", "percent")], rows: rows.map((r) => [name(r.key), r.total, r.accepted, percent(r.accepted, r.total)]), chart: 1 });
  const applications = byStatus.reduce((sum, r) => sum + r.total, 0);
  const submitted = teams.filter((t) => t.status && t.status !== "draft").length;
  const reports: Report[] = [
    { key: "basvuru-durumu", title: "Başvuruların durumu", columns: [col("Durum"), col("Başvuru"), col("Pay", "percent")], rows: byStatus.map((r) => [APPLICATION_STATUS_LABELS[r.key as keyof typeof APPLICATION_STATUS_LABELS], r.total, percent(r.total, applications)]), chart: 1 },
    { key: "davetler", title: "Kabul ve ret cevapları", columns: [col("Cevap"), col("Davet")], rows: invited.map((r) => [INVITATION_STATUS_LABELS[r.status as keyof typeof INVITATION_STATUS_LABELS], r.total]), chart: 1, note: "Bütün etkinliği gösterir, süzgeçten etkilenmez." },
    { key: "gunluk-basvuru", title: "Günlere göre başvuru", columns: [col("Gün"), col("Başvuru")], rows: [...byDay].sort((a, b) => a.key.localeCompare(b.key)).map((r) => [r.key.split("-").reverse().join("."), r.total]), chart: 1 },
    breakdown("kategori", "Programcı ve tasarımcı", "Kategori", byCategory, (k) => CATEGORY_LABELS[k as keyof typeof CATEGORY_LABELS]),
    breakdown("fakulte", "Fakülteler", "Fakülte", byFaculty), breakdown("bolum", "Bölümler", "Bölüm", byDepartment),
    breakdown("sinif", "Sınıflar", "Sınıf", [...byGrade].sort((a, b) => Number(a.key) - Number(b.key)), (k) => gradeLabel(Number(k))),
    { key: "tekrar-basvuru", title: "Tekrar başvuranlar", columns: [col("Grup"), col("Başvuru"), col("Pay", "percent")], chart: 1, rows: repeat.total === 0 ? [] : [["İlk kez başvuran", repeat.total - repeat.repeated, percent(repeat.total - repeat.repeated, repeat.total)], ["Önceki yıllarda da başvuran", repeat.repeated, percent(repeat.repeated, repeat.total)], ["Bunlardan önceden reddedilen", repeat.rejected, percent(repeat.rejected, repeat.total)]] },
    { key: "devam", title: "Oturumlara devam", columns: [col("Oturum"), col("Tarih"), col("Geldi"), col("Geç"), col("Mazeretli"), col("Gelmedi")], rows: sessions.map((s) => [s.title, s.day, s.came, s.late, s.excused, s.absent]), chart: 2 },
    { key: "egitim-saati", title: "Eğitim saatleri", columns: [col("Eğitim"), col("Oturum"), col("Planlanan", "hours"), col("Onaylanan", "hours")], rows: training.map((t) => [t.title, t.sessions, round(t.planned / 60, 2), round(t.approved / 60, 2)]), chart: 2 },
    { key: "hakedis", title: "Eğitmen hakedişleri", columns: [col("Kişi"), col("Süre", "hours"), col("Hakediş", "money"), col("Ödenen", "money")], rows: payroll.totals.map((t) => [t.fullName, round(t.minutes / 60, 2), t.amount, t.paid]), chart: 2 },
    { key: "teslim", title: "Takım teslimleri", columns: [col("Takım"), col("Oyun"), col("Durum"), col("Sürüm"), col("Son teslim")], rows: teams.map((t) => [t.team, t.game, t.status ? GAME_STATUS_LABELS[t.status] : "Teslim yok", t.versions, t.last]) },
    { key: "juri", title: "Jüri ilerlemesi", columns: [col("Jüri"), col("Tamamlanan"), col("Toplam"), col("İlerleme", "percent")], rows: jury.rows.map((r) => { const done = r.evaluations.filter((e) => e.evaluation?.status === "submitted").length; return [r.fullName, done, r.evaluations.length, percent(done, r.evaluations.length)]; }), chart: 1 },
    { key: "sonuclar", title: "Sonuçlar", columns: [col("Sıra"), col("Oyun"), col("Takım"), col("Puan")], rows: (results?.ranking ?? []).map((r) => [r.rank, r.name, r.team, round(Number(r.finalScore), 2)]), chart: 3, note: results && !results.announced ? "Henüz açıklanmadı, yalnızca organizatörler görür." : undefined },
    { key: "butce", title: "Bütçe", columns: [col("Kalem"), col("Tür"), col("Planlanan", "money"), col("Gerçekleşen", "money")], rows: budget.lines.map((l) => [l.label, DIRECTION_LABELS[l.direction], l.planned, l.actual]), chart: 3 },
  ];
  return {
    reports, faculties: faculties.map((f) => f.name),
    headline: { applications, participants: active.length, attendance: rates.length ? round(rates.reduce((a, b) => a + b, 0) / rates.length) : null, submitted, teams: teams.length, juryMissing: jury.missing },
  };
}
const earlier = (condition: ReturnType<typeof sql>) => sql`exists (select 1 from applications p join events pe on pe.id = p.event_id join events e on e.id = a.event_id where p.student_no = a.student_no and pe.year < e.year and p.email_verified_at is not null and ${condition})`;

/** Yıllar arası karşılaştırma (19.13). Kişi yalnızca yönettiği etkinlikleri görür. */
export async function compareEvents(db: Database, actor: Actor): Promise<Report> {
  const ids = actor.roles.map((r) => r.eventId).filter((eventId) => can(actor, "event.manage", { eventId }));
  const scope = can(actor, "events.viewAll") ? sql`true` : ids.length ? sql`e.id in (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)})` : sql`false`;
  const { rows } = await db.execute<Record<"name", string> & Record<"year" | "applications" | "accepted" | "participants" | "programmers" | "designers" | "minutes" | "teams" | "games" | "cost", number> & { id: string }>(sql`
    select e.id, e.name, e.year, (select count(*) from applications a where a.event_id = e.id and a.email_verified_at is not null)::int as applications,
      (select count(*) from participants p join applications a on a.id = p.application_id where p.event_id = e.id and a.email_verified_at is not null)::int as accepted,
      (select count(*) from participants p where p.event_id = e.id and p.status = 'active')::int as participants,
      (select count(*) from participants p where p.event_id = e.id and p.status = 'active' and p.category = 'programmer')::int as programmers,
      (select count(*) from participants p where p.event_id = e.id and p.status = 'active' and p.category = 'designer')::int as designers,
      (select coalesce(sum(s.planned_minutes), 0) from training_sessions s where s.event_id = e.id and s.cancelled_at is null)::int as minutes,
      (select count(*) from teams t where t.event_id = e.id)::int as teams, (select count(*) from games g where g.event_id = e.id and g.status in ('submitted', 'published'))::int as games
    from events e where e.status <> 'draft' and ${scope} order by e.year, e.name`);
  const summarize = async (r: (typeof rows)[number]): Promise<Cell[]> => {
    const [attendance, budget] = await Promise.all([calculateAttendance(db, r.id), getBudget(db, actor, r.id)]);
    const rates = attendance.flatMap((a) => (a.isActive && a.rate !== null ? [a.rate] : []));
    return [`${r.name} (${r.year})`, r.applications, r.participants, percent(r.accepted, r.applications), r.programmers, r.designers, rates.length ? round(rates.reduce((a, b) => a + b, 0) / rates.length) : null, round(r.minutes / 60, 1), r.teams, r.games, budget.expense.actual];
  };
  const result: Cell[][] = [];
  // Dörderli: hepsi sırayla yapılırsa sayfa etkinlik sayısıyla uzar, hepsi birden yapılırsa bağlantı havuzunu doldurur.
  for (let i = 0; i < rows.length; i += 4) result.push(...await Promise.all(rows.slice(i, i + 4).map(summarize)));
  return { key: "karsilastirma", title: "Yıllara göre karşılaştırma", rows: result, columns: [col("Etkinlik"), col("Başvuru"), col("Katılımcı"), col("Kabul oranı", "percent"), col("Programcı"), col("Tasarımcı"), col("Devam", "percent"), col("Eğitim", "hours"), col("Takım"), col("Teslim edilen oyun"), col("Gider", "money")] };
}

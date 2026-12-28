import type { Metadata } from "next";
import Link from "next/link";
import { SelectField } from "@/components/form";
import { ReportTable } from "@/components/report-table";
import { getDb } from "@/db/client";
import { CATEGORY_LABELS, gradeLabel, toOptions } from "@/lib/labels";
import { readParams } from "@/lib/search-params";
import { can } from "@/modules/auth/authorization";
import { getEventReports } from "@/modules/reports/reports";
import { requireEventActor } from "@/server/event-page";
import { readReportFilter } from "./report-filter";

export const metadata: Metadata = { title: "Raporlar" };

export default async function ReportsPage({ params, searchParams }: PageProps<"/etkinlikler/[eventId]/raporlar">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.manage", { eventId: id }));
  const filter = readReportFilter(readParams(await searchParams));
  const { reports, faculties, headline: h } = await getEventReports(getDb(), actor, eventId, filter);
  const query = new URLSearchParams({ ...(filter.category && { kategori: filter.category }), ...(filter.grade !== undefined && { sinif: String(filter.grade) }), ...(filter.faculty && { fakulte: filter.faculty }) });
  const download = (type: string, key?: string) => `/etkinlikler/${eventId}/raporlar/disa-aktar?${new URLSearchParams([...query, ["tur", type], ...(key ? [["rapor", key]] : [])])}`;
  const filled = reports.filter((r) => r.rows.length);
  const empty = reports.filter((r) => !r.rows.length);
  return (
    <div className="grid gap-10">
      <dl className="flex flex-wrap gap-x-10 gap-y-5">
        {[["Başvuru", h.applications], ["Katılımcı", h.participants], ["Ortalama devam", h.attendance === null ? "-" : `%${h.attendance.toLocaleString("tr-TR")}`], ["Teslim eden takım", `${h.submitted} / ${h.teams}`], ["Eksik jüri puanı", h.juryMissing]]
          .map(([label, value]) => <div key={label} className="flex flex-col-reverse"><dt className="text-muted">{label}</dt><dd className="text-3xl font-bold tabular-nums">{value}</dd></div>)}
      </dl>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <form className="flex flex-wrap items-end gap-4">
          <SelectField label="Kategori" name="kategori" placeholder="Hepsi" defaultValue={filter.category} options={toOptions(CATEGORY_LABELS)} />
          <SelectField label="Sınıf" name="sinif" placeholder="Hepsi" defaultValue={filter.grade?.toString()} options={[0, 1, 2, 3, 4].map((g) => ({ value: String(g), label: gradeLabel(g) }))} />
          <SelectField label="Fakülte" name="fakulte" placeholder="Hepsi" defaultValue={filter.faculty} options={faculties.map((f) => ({ value: f, label: f }))} />
          <button className="button button-quiet">Başvuruları süz</button>
        </form>
        <div className="flex flex-wrap gap-3"><a className="button button-quiet" href={download("xlsx")} download>Excel indir</a><a className="button button-quiet" href={download("pdf")} download>PDF indir</a></div>
      </div>
      {filled.map((r) => (
        <section key={r.key} aria-labelledby={r.key}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 id={r.key} className="text-xl font-semibold">{r.title}</h2>
            <a className="link inline-flex min-h-11 items-center" href={download("csv", r.key)} download aria-label={`${r.title} CSV indir`}>CSV indir</a>
          </div>
          {r.note && <p className="mb-2 text-muted">{r.note}</p>}
          <ReportTable report={r} />
        </section>
      ))}
      {empty.length > 0 && <p className="text-muted">Henüz verisi olmayan raporlar: {empty.map((r) => r.title.toLocaleLowerCase("tr")).join(", ")}.</p>}
      <p><Link className="link" href="/karsilastirma">Yıllara göre karşılaştır</Link></p>
    </div>
  );
}

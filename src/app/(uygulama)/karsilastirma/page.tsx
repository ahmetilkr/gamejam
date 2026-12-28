import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ReportTable } from "@/components/report-table";
import { getDb } from "@/db/client";
import { managesAnyEvent } from "@/modules/auth/authorization";
import { compareEvents } from "@/modules/reports/reports";
import { requireActorWho } from "@/server/request";

export const metadata: Metadata = { title: "Karşılaştırma" };
/** Ölçüler farklı olduğu için her biri kendi çubuğuyla gösterilir. */
const CHARTS = [1, 2, 6, 7, 9, 10];

export default async function ComparisonPage() {
  const actor = await requireActorWho(managesAnyEvent);
  const report = await compareEvents(getDb(), actor);
  return (
    <>
      <PageHeader title="Yıllara göre karşılaştırma">Yayınlanmış ve arşivlenmiş etkinlikler.</PageHeader>
      {report.rows.length === 0 ? <p className="panel">Karşılaştırılacak etkinlik yok.</p> : (
        <div className="grid gap-10">
          <div className="grid gap-10 md:grid-cols-2">
            {CHARTS.map((i) => (
              <section key={i} aria-label={report.columns[i].label}>
                <h2 className="mb-2 text-xl font-semibold">{report.columns[i].label}</h2>
                <ReportTable report={{ key: String(i), title: report.columns[i].label, columns: [report.columns[0], report.columns[i]], rows: report.rows.map((r) => [r[0], r[i]]), chart: 1 }} />
              </section>
            ))}
          </div>
          <section aria-labelledby="tablo">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 id="tablo" className="text-xl font-semibold">Bütün değerler</h2>
              <div className="flex flex-wrap gap-3">{[["xlsx", "Excel"], ["csv", "CSV"], ["pdf", "PDF"]].map(([type, label]) => <a key={type} className="button button-quiet" href={`/karsilastirma/disa-aktar?tur=${type}`} download>{label} indir</a>)}</div></div>
            <ReportTable report={report} />
          </section>
        </div>
      )}
    </>
  );
}

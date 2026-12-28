import { Fragment } from "react";
import type { Report } from "@/modules/reports/reports";
import { formatCell } from "@/modules/reports/format";

/** Grafik ve tablo aynı yerdedir: çubuk değerin yanında durur, bilgi renge bağlı değildir. */
function Bar({ share, title }: { share: number; title: string }) {
  return <td aria-hidden className="hidden w-1/3 py-2 pr-4 sm:table-cell" title={title}>{share > 0 && <div className="h-3 min-w-px rounded-r bg-accent" style={{ width: `${share * 100}%` }} />}</td>;
}

export function ReportTable({ report }: { report: Report }) {
  const { chart } = report;
  const highest = chart === undefined ? 0 : Math.max(0, ...report.rows.map((r) => Number(r[chart] ?? 0)));
  const isNumber = (i: number) => report.rows.every((r) => typeof r[i] !== "string");
  return (
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={`${report.title} tablosu`}>
      <table className="w-full text-left">
        <thead>
          <tr className="border-b border-rule">
            {report.columns.map((c, i) => (
              <Fragment key={c.label}>
                <th scope="col" className={`py-2 pr-4 font-semibold ${i > 0 && isNumber(i) ? "text-right" : ""}`}>{c.label}</th>
                {i === chart && <td aria-hidden className="hidden sm:table-cell" />}
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {report.rows.map((row, n) => (
            <tr key={n} className="border-b border-rule">
              {row.map((v, i) => (
                <Fragment key={i}>
                  {i === 0 ? <th scope="row" className="py-2 pr-4 font-normal">{formatCell(v)}</th>
                    : <td className={`py-2 pr-4 ${isNumber(i) ? "text-right tabular-nums" : ""}`}>{formatCell(v, report.columns[i].unit)}</td>}
                  {i === chart && <Bar share={highest ? Number(v ?? 0) / highest : 0} title={`${row[0]}: ${formatCell(v, report.columns[i].unit)}`} />}
                </Fragment>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

import writeExcel from "write-excel-file/node";
import { toCsv } from "@/lib/csv";
import { formatDateTime } from "@/lib/labels";
import { createPdf } from "@/lib/pdf";
import { formatCell, heading } from "./format";
import type { Report } from "./reports";

export const reportCsv = (report: Report) => toCsv(report.columns.map(heading), report.rows.map((r) => r.map((v) => (typeof v === "number" ? String(v).replace(".", ",") : v))));

/** Her rapor ayrı sayfada. Metin hücreleri metin olarak yazılır; "=" ile başlayan değer formül olmaz. */
export const reportExcel = (reports: Report[]) => writeExcel(reports.map((report) => ({
  sheet: report.title.slice(0, 31), columns: report.columns.map((_, i) => ({ width: i === 0 ? 36 : 18 })), stickyRowsCount: 1,
  data: [report.columns.map((c) => ({ value: heading(c), type: String, fontWeight: "bold" as const })), ...report.rows.map((r) => r.map((v) => (v === null ? null : typeof v === "number" ? { value: v, type: Number } : { value: v, type: String })))],
}))).toBuffer();

export function reportPdf(title: string, reports: Report[]) {
  return createPdf({ title }, (doc) => {
    const { left, right } = doc.page.margins;
    const width = doc.page.width - left - right;
    const bottom = () => doc.page.height - doc.page.margins.bottom;
    doc.font("bold").fontSize(18).text(title).font("regular").fontSize(9).fillColor("#555555").text(formatDateTime(new Date())).fillColor("#111111");
    const filled = reports.filter((r) => r.rows.length);
    if (!filled.length) doc.moveDown().font("regular").text("Kayıt yok.");
    for (const report of filled) {
      const first = typeof report.rows[0][0] === "number" ? 0.1 : report.columns.length > 4 ? 0.22 : report.columns.length > 2 ? 0.34 : 0.6;
      const widths = report.columns.map((_, i) => (i === 0 ? width * first : (width * (1 - first)) / (report.columns.length - 1)));
      const line = (cells: string[], font: string) => {
        doc.font(font).fontSize(9);
        const height = Math.max(...cells.map((c, i) => doc.heightOfString(c, { width: widths[i] - 8 }))) + 8;
        if (doc.y + height > bottom()) doc.addPage();
        const y = doc.y;
        let x = left;
        cells.forEach((c, i) => { doc.text(c, x, y + 4, { width: widths[i] - 8, align: i > 0 && report.rows.every((r) => typeof r[i] !== "string") ? "right" : "left" }); x += widths[i]; });
        doc.moveTo(left, y + height).lineTo(left + width, y + height).lineWidth(0.5).strokeColor("#cccccc").stroke();
        doc.x = left;
        doc.y = y + height;
      };
      if (doc.y + 80 > bottom()) doc.addPage();
      doc.moveDown(1.5).font("bold").fontSize(12).text(report.title, left).moveDown(0.3);
      line(report.columns.map((c) => c.label), "bold");
      for (const row of report.rows) line(row.map((v, i) => formatCell(v, report.columns[i].unit)), "regular");
    }
  });
}

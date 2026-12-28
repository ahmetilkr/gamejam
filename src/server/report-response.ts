import "server-only";
import { csvResponse } from "@/lib/csv";
import { AppError } from "@/lib/errors";
import { pdfResponse } from "@/lib/pdf";
import { reportCsv, reportExcel, reportPdf } from "@/modules/reports/export";
import type { Report } from "@/modules/reports/reports";

/** CSV tek raporu, Excel ve PDF bütün raporları içerir. */
export async function reportResponse(type: string, title: string, reports: Report[]) {
  if (!reports.length) throw new AppError("NOT_FOUND", "Rapor bulunamadı.");
  if (type === "csv") return csvResponse(reports[0].key, reportCsv(reports[0]));
  if (type === "pdf") return pdfResponse("rapor", await reportPdf(title, reports));
  if (type !== "xlsx") throw new AppError("NOT_FOUND", "Rapor bulunamadı.");
  return new Response(new Uint8Array(await reportExcel(reports)), {
    headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": "attachment; filename=\"rapor.xlsx\"", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}

import type { readParams } from "@/lib/search-params";
import type { ReportFilter } from "@/modules/reports/reports";

/** Ekran ve dışa aktarma aynı adres süzgecini okur. */
export function readReportFilter(read: ReturnType<typeof readParams>): ReportFilter {
  const grade = read.number("sinif");
  return { category: read.oneOf("kategori", ["programmer", "designer"] as const), grade: grade !== undefined && grade >= 0 && grade <= 8 ? grade : undefined, faculty: read.text("fakulte") || undefined };
}

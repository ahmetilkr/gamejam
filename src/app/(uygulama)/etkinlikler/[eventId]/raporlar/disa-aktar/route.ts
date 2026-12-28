import { getDb } from "@/db/client";
import { readParams } from "@/lib/search-params";
import { getEventSummary } from "@/modules/events/team-roles";
import { getEventReports } from "@/modules/reports/reports";
import { reportResponse } from "@/server/report-response";
import { exportRoute } from "@/server/export";
import { readReportFilter } from "../report-filter";

export const GET = (request: Request, { params }: RouteContext<"/etkinlikler/[eventId]/raporlar/disa-aktar">) => exportRoute(params, async (actor, eventId) => {
  const read = readParams(Object.fromEntries(new URL(request.url).searchParams));
  const [{ reports }, event] = await Promise.all([getEventReports(getDb(), actor, eventId, readReportFilter(read)), getEventSummary(getDb(), actor, eventId)]);
  const key = read.text("rapor");
  return reportResponse(read.text("tur"), `${event.name} raporu`, key ? reports.filter((r) => r.key === key) : reports);
});

import { getDb } from "@/db/client";
import { csvResponse, toCsv } from "@/lib/csv";
import { CATEGORY_LABELS } from "@/lib/labels";
import { listAttendanceSummary } from "@/modules/attendance/attendance";
import { exportRoute } from "@/server/export";

export const GET = (_request: Request, { params }: RouteContext<"/etkinlikler/[eventId]/devam/disa-aktar">) => exportRoute(params, async (actor, eventId) => {
  const { rows } = await listAttendanceSummary(getDb(), actor, eventId);
  return csvResponse("devam", toCsv(["Ad soyad", "Kategori", "Oturum", "Geldi", "Geç", "Mazeretli", "Gelmedi", "Oran (%)", "Koşul"],
    rows.map((r) => [r.fullName, CATEGORY_LABELS[r.category], r.counted, r.present, r.late, r.excused, r.absent, r.rate === null ? "" : String(r.rate).replace(".", ","), r.meetsRequirement ? "Karşılıyor" : "Karşılamıyor"])));
});

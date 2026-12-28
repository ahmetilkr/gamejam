import { getDb } from "@/db/client";
import { csvResponse, toCsv } from "@/lib/csv";
import { EARNING_STATUS_LABELS, formatDateTime, PAY_UNIT_LABELS, ROLE_LABELS } from "@/lib/labels";
import { getPayroll } from "@/modules/payroll/payroll";
import { exportRoute } from "@/server/export";

export const GET = (_request: Request, { params }: RouteContext<"/etkinlikler/[eventId]/hakedis/disa-aktar">) => exportRoute(params, async (actor, eventId) => {
  const { entries } = await getPayroll(getDb(), actor, eventId);
  return csvResponse("hakedis", toCsv(["Ad soyad", "Görev", "Eğitim", "Oturum", "Planlanan dk", "Onaylanan dk", "Tarife", "Birim", "Tutar", "Durum", "Ödeme tarihi", "Açıklama"],
    entries.filter((e) => e.earningId).map((e) => [
      e.fullName, ROLE_LABELS[e.role], e.title, formatDateTime(e.startsAt), e.plannedMinutes, e.minutes, e.unitRate?.replace(".", ","), e.unit && PAY_UNIT_LABELS[e.unit], e.amount?.replace(".", ","),
      e.status && EARNING_STATUS_LABELS[e.status], e.paidAt && formatDateTime(e.paidAt), e.note,
    ])));
});

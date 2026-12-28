import { getDb } from "@/db/client";
import { csvResponse, toCsv } from "@/lib/csv";
import { DIRECTION_LABELS } from "@/lib/labels";
import { getBudget } from "@/modules/resources/budget";
import { exportRoute } from "@/server/export";

const money = (value: number) => value.toFixed(2).replace(".", ",");
export const GET = (_request: Request, { params }: RouteContext<"/etkinlikler/[eventId]/butce/disa-aktar">) => exportRoute(params, async (actor, eventId) => {
  const { lines, income, expense } = await getBudget(getDb(), actor, eventId);
  return csvResponse("butce", toCsv(["Tür", "Kategori", "Planlanan (TL)", "Gerçekleşen (TL)"], [
    ...lines.map((l) => [DIRECTION_LABELS[l.direction], l.label, money(l.planned), money(l.actual)]),
    ["Gelir", "Toplam", money(income.planned), money(income.actual)], ["Gider", "Toplam", money(expense.planned), money(expense.actual)],
  ]));
});

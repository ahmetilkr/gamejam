import { formatMoney } from "@/lib/labels";
import type { Cell, Report } from "./reports";

const UNITS = { money: "TL", percent: "%", hours: "sa" } as const;
export const heading = (c: Report["columns"][number]) => (c.unit ? `${c.label} (${UNITS[c.unit]})` : c.label);
export function formatCell(value: Cell, unit?: Report["columns"][number]["unit"]) {
  if (value === null) return "-";
  if (typeof value === "string") return value;
  if (unit === "money") return formatMoney(value);
  const text = value.toLocaleString("tr-TR", { maximumFractionDigits: 2 });
  return unit === "percent" ? `%${text}` : unit === "hours" ? `${text} sa` : text;
}

import { parseIstanbul } from "./istanbul-time";

const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(+parseIstanbul(v));
/** Süzgeçteki iki günü zaman aralığına çevirir; son gün dahildir, geçersiz değer yok sayılır. */
export const dayRange = (first: string, last: string) => ({
  from: isDay(first) ? parseIstanbul(first) : undefined, to: isDay(last) ? new Date(+parseIstanbul(last) + 24 * 3600_000) : undefined,
});

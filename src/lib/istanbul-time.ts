// Türkiye 2016'dan beri yıl boyu UTC+3 kullanır; formdaki tarih-saat bu dilimde yorumlanır.
const OFFSET = "+03:00";
const OFFSET_MS = 3 * 3600_000;

/** "2027-03-01T09:00" biçimindeki form değerini tarihe çevirir. */
export const parseIstanbul = (value: string) => new Date(`${value.length === 10 ? `${value}T00:00` : value}:00${OFFSET}`);
export const toInputValue = (date: Date | null | undefined) =>
  date ? new Date(date.getTime() + OFFSET_MS).toISOString().slice(0, 16) : "";
/** İstanbul gününü "2027-03-01" olarak verir. */
export const istanbulDay = (date: Date) => new Date(date.getTime() + OFFSET_MS).toISOString().slice(0, 10);

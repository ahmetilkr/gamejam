export const COLUMNS = 12;

/** Kutuları verilen sırayla 12 sütunluk satırlara dizer. Satırda boşluk kalırsa en geniş kutu büyür; düzenleyici bölüm gizlese de delik oluşmaz. */
export function tileSpans(sizes: number[]) {
  const spans = [...sizes];
  let start = 0;
  let used = 0;
  const closeRow = (end: number) => {
    if (end === start) return;
    const row = spans.slice(start, end);
    spans[start + row.indexOf(Math.max(...row))] += COLUMNS - used;
  };
  sizes.forEach((size, i) => {
    if (used + size > COLUMNS) { closeRow(i); start = i; used = 0; }
    used += size;
  });
  closeRow(sizes.length);
  return spans;
}

import { sql, type SQL } from "drizzle-orm";

// Türkçe harfler sadeleştirilir: "ilker isik" araması "İlker Işık" kaydını bulur.
// "İ" küçülünce "i" ve birleşen nokta (U+0307) olur; karşılığı olmayan son karakter silinir.
const FOLD_FROM = "ışçğöü\u0307";
const FOLD_TO = "iscgou";
const foldForSearch = (text: string) =>
  [...text.toLowerCase()].map((c) => (FOLD_FROM.includes(c) ? FOLD_TO[FOLD_FROM.indexOf(c)] ?? "" : c)).join("");

/** Kişi listelerinde arama. Aranan metin boşsa koşul yoktur. */
export function matchesSearch(search: string | undefined, text: SQL) {
  const folded = foldForSearch(search?.trim() ?? "");
  // `position` kullanılır; aranan metindeki % ve _ özel anlam taşımaz.
  return folded ? sql`position(${folded} in translate(lower(${text}), ${FOLD_FROM}, ${FOLD_TO})) > 0` : undefined;
}

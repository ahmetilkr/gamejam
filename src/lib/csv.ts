/** Excel'in Türkçe ayarında sütunlar noktalı virgülle ayrılır; BOM Türkçe harflerin doğru açılmasını sağlar. */
export function toCsv(header: string[], rows: (string | number | null | undefined)[][]) {
  const cell = (value: string | number | null | undefined) => {
    const text = value == null ? "" : String(value);
    // Formül gibi başlayan hücre Excel'de çalıştırılabilirdi; başına kesme işareti konur.
    const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return /[";\r\n]/.test(safe) ? `"${safe.replaceAll("\"", "\"\"")}"` : safe;
  };
  return `\ufeff${[header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`;
}
export const csvResponse = (name: string, body: string) => new Response(body, {
  headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"`, "Cache-Control": "private, no-store" },
});

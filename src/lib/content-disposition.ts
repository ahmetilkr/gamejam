/** `filename*` tanımayan eski indiriciler sadeleştirilmiş adı kullanır; tanıyanlar Türkçe harfli aslını (RFC 6266). */
export function contentDisposition(type: "inline" | "attachment", name: string) {
  const plain = name.replaceAll("ı", "i").normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\x20-\x7e]|["\\%]/g, "_");
  return `${type}; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
}

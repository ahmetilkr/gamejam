type SearchParams = Record<string, string | string[] | undefined>;
/** Adres çubuğundan gelen değerler: tekrarlanan veya uzun değer yok sayılır. */
export function readParams(params: SearchParams) {
  const text = (name: string) => { const v = params[name]; return typeof v === "string" && v.length <= 200 ? v : ""; };
  return {
    text,
    oneOf: <T extends string>(name: string, allowed: readonly T[]) => allowed.find((a) => a === text(name)),
    number: (name: string) => { const n = Number(text(name)); return text(name) !== "" && Number.isInteger(n) ? n : undefined; },
    page: () => { const n = Number(text("sayfa")); return Number.isInteger(n) && n > 0 ? n : 1; },
  };
}

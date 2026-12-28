/**
 * Genel istek sınırı (23.7). Bellekte tutulur ve her dakika sıfırlanır; sunucu birden fazla kopyayla çalışırsa her
 * kopya ayrı sayar. Giriş, şifre, başvuru ve oy denemeleri ayrıca veritabanında sayılır (`auth/rate-limit.ts`).
 */
export const REQUEST_LIMITS = {
  /** Yarışma salonundaki 150 kişi aynı IP'yi paylaşabilir; görseller ve sayfa parçaları da sayılır. */
  read: 10_000,
  write: 600,
  /** Excel, PDF ve belge üretimi pahalıdır. */
  export: 60,
};
type Kind = keyof typeof REQUEST_LIMITS;
const EXPORT_PATH = /\/(disa-aktar|onizleme)$|^\/api\/belgeler\//;
export const kindOf = (method: string, path: string): Kind => (method !== "GET" && method !== "HEAD" ? "write" : EXPORT_PATH.test(path) ? "export" : "read");

export function createRequestLimiter(limits: Record<Kind, number> = REQUEST_LIMITS, now = Date.now) {
  let window = 0;
  const counts = new Map<string, number>();
  /** İzin varsa `null`, yoksa beklenecek saniye. */
  return (kind: Kind, client: string) => {
    const current = Math.floor(now() / 60_000);
    if (current !== window) { counts.clear(); window = current; }
    const key = `${kind} ${client}`;
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    return count > limits[kind] ? Math.ceil(((current + 1) * 60_000 - now()) / 1000) : null;
  };
}

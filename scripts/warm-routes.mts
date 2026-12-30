import { readdirSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

/**
 * Geliştirme sunucusunda bir sayfanın ilk açılışı yavaştır: Next.js sayfayı o an derler, adresinde değişken olan
 * sayfalarda (`[eventId]`) ayrıca bir süreç açıp bekler. Buradaki istekler bunu kimse tıklamadan, arka planda yaptırır.
 * İstekler girişsiz GET'tir ve var olmayan kayıt sorar; hiçbir şeyi değiştirmez.
 */
const APP_DIR = "src/app";
const PLACEHOLDER = "00000000-0000-4000-8000-000000000000";
/** `next.config.ts` bu işaretli istekleri terminale yazmaz. */
const MARK = "on-hazirlik=1";
/** İlk tıklanacak sayfalar; kalanı arkasından gelir. */
const FIRST = ["/", "/giris", "/panel", `/etkinlikler/${PLACEHOLDER}`];
const CONCURRENCY = 4;

/** `(uygulama)/etkinlikler/[eventId]/page.tsx` dosyasından `/etkinlikler/<örnek>` adresi. */
export function routePaths(files: string[]): string[] {
  const paths = files.map((f) => f.replaceAll("\\", "/")).filter((f) => /(^|\/)(page\.tsx|route\.ts)$/.test(f)).map((file) => {
    const parts = file.split("/").slice(0, -1).filter((part) => !/^\(.+\)$/.test(part));
    return `/${parts.map((part) => (part.startsWith("[") ? PLACEHOLDER : part)).join("/")}`;
  });
  const rank = (path: string) => (FIRST.includes(path) ? FIRST.indexOf(path) : FIRST.length);
  return [...new Set(paths)].sort((a, b) => rank(a) - rank(b));
}

export async function warmRoutes(base: string, signal: AbortSignal) {
  const visit = (path: string) => fetch(`${base}${path}?${MARK}`, { redirect: "manual", signal }).then(async (r) => { await r.arrayBuffer(); return r.status < 500; }).catch(() => false);
  const queue = routePaths(readdirSync(APP_DIR, { recursive: true, encoding: "utf8" }));
  // Sunucu açılana kadar bekler. Yanıt hata da olsa sunucu açıktır.
  while (!signal.aborted && !(await fetch(`${base}${queue[0]}?${MARK}`, { redirect: "manual", signal }).then((r) => r.arrayBuffer()).then(() => true, () => false))) await sleep(300);
  if (signal.aborted) return;
  const start = performance.now();
  console.log("Sayfalar arka planda hazırlanıyor. Siteyi şimdiden kullanabilirsin.");
  const pending = queue.slice(1);
  const failed: string[] = [];
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    for (let path = pending.shift(); path && !signal.aborted; path = pending.shift()) if (!(await visit(path))) failed.push(path);
  }));
  // Windows'ta Next.js ara sıra kilitli dosyaya takılır (EPERM); aynı istek sonra tek başına geçer.
  let missing = 0;
  for (const path of failed) if (!signal.aborted && !(await visit(path))) missing++;
  if (signal.aborted) return;
  const seconds = Math.round((performance.now() - start) / 1000);
  console.log(`Sayfalar hazır (${seconds} saniye)${missing ? `; ${missing} sayfa hazırlanamadı, ilk açılışı yavaş olur` : ""}.`);
}

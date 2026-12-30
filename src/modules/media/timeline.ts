const HOUR = 3600_000;
const ISTANBUL_OFFSET = 3;
/** Bir durağın çizgide kapladığı saat; daha sık fotoğraflar aynı destede toplanır. */
export const STOP_HOURS = 4.9;
const EDGE_HOURS = 3;

export type Stop<Photo> = { /** Çizginin başından uzaklık, saat. */ position: number; time: number; photos: Photo[] };
export type Timeline<Photo> = { /** Çizginin başladığı saat (0-24, İstanbul); gökyüzü buna göre kayar. */ startHour: number; hours: number; stops: Stop<Photo>[] };

/**
 * Fotoğrafları saatlerine göre çizgiye yerleştirir. Fotoğrafsız geçen tam günler çıkarılır;
 * yalnızca tam gün çıktığı için gökyüzü her durakta fotoğrafın saatini göstermeye devam eder.
 */
export function buildTimeline<Photo extends { time: number }>(photos: Photo[]): Timeline<Photo> {
  const stops: Stop<Photo>[] = [];
  for (const photo of [...photos].sort((a, b) => a.time - b.time)) {
    const last = stops.at(-1);
    const gap = last ? (photo.time - last.time) / HOUR : 0;
    if (last && gap < STOP_HOURS) { last.photos.push(photo); continue; }
    const shortGap = gap % 24;
    stops.push({ position: last ? last.position + (shortGap < STOP_HOURS && gap >= 24 ? shortGap + 24 : shortGap) : EDGE_HOURS, time: photo.time, photos: [photo] });
  }
  const start = stops.length ? stops[0].time / HOUR + ISTANBUL_OFFSET - EDGE_HOURS : 0;
  return { startHour: start % 24, hours: (stops.at(-1)?.position ?? 0) + EDGE_HOURS, stops };
}

/** Çizgideki bir noktanın gerçek zamanı; günlerin çıkarıldığı arada yakın olan durağa göre hesaplanır. */
export function timeAt(stops: Pick<Stop<unknown>, "position" | "time">[], position: number) {
  const nearest = stops.reduce((best, s) => (Math.abs(s.position - position) < Math.abs(best.position - position) ? s : best));
  return nearest.time + (position - nearest.position) * HOUR;
}

import { describe, expect, it } from "vitest";
import { buildTimeline, timeAt } from "@/modules/media/timeline";

const at = (iso: string) => ({ time: +new Date(`${iso}:00+03:00`) });

describe("galerinin zaman çizgisi", () => {
  it("fotoğrafları saat sırasına koyar, yakın olanları aynı destede toplar", () => {
    const { stops, startHour, hours } = buildTimeline([at("2027-03-06T04:00"), at("2027-03-05T18:00"), at("2027-03-05T20:30")]);
    expect(stops.map((s) => [s.position, s.photos.length])).toEqual([[3, 2], [13, 1]]);
    expect(startHour).toBe(15);
    expect(hours).toBe(16);
  });
  it("fotoğrafsız tam günleri çıkarır, günün saati aynı kalır", () => {
    const { stops, startHour } = buildTimeline([at("2027-03-05T18:00"), at("2027-03-15T06:00"), at("2027-03-17T07:00")]);
    expect(stops.map((s) => s.position)).toEqual([3, 15, 40]);
    for (const s of stops) expect((startHour + s.position) % 24).toBe(new Date(s.time + 3 * 3600_000).getUTCHours());
  });
  it("çizgideki noktayı en yakın durağa göre zamana çevirir", () => {
    const { stops } = buildTimeline([at("2027-03-05T18:00"), at("2027-03-15T06:00")]);
    expect(timeAt(stops, 5)).toBe(at("2027-03-05T20:00").time);
    expect(timeAt(stops, 14)).toBe(at("2027-03-15T05:00").time);
  });
  it("fotoğraf yoksa boş döner", () => expect(buildTimeline([]).stops).toEqual([]));
});

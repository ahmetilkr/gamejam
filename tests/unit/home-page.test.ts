import { describe, expect, it } from "vitest";
import { formatDayRange } from "@/lib/labels";
import { eventStateLabel, seasonOf } from "@/modules/events/home-page";

describe("ana sayfa kartları", () => {
  it("mevsim önce etkinliğin adından, yoksa yarışmanın ayından bulunur", () => {
    const july = new Date("2026-07-10T09:00:00Z");
    expect(seasonOf("Demo Bahar Jam", july)).toBe("bahar");
    expect(seasonOf("SONBAHAR JAM", july)).toBe("guz");
    expect(seasonOf("KIŞ Kampı", july)).toBe("kis");
    expect(seasonOf("Yazılım Kulübü Jam", new Date("2026-01-10T09:00:00Z"))).toBe("kis");
    expect(seasonOf("BAÜN Jam", july)).toBe("yaz");
  });
  it("tarih aralığı aynı ayda kısalır, farklı ayda iki ay da yazılır", () => {
    expect(formatDayRange(new Date("2027-02-12T09:00:00Z"), new Date("2027-02-14T09:00:00Z"))).toBe("12-14 Şubat");
    expect(formatDayRange(new Date("2027-01-30T09:00:00Z"), new Date("2027-02-02T09:00:00Z"))).toBe("30 Ocak - 2 Şubat");
    expect(formatDayRange(new Date("2027-02-12T06:00:00Z"), new Date("2027-02-12T15:00:00Z"))).toBe("12 Şubat");
  });
  it("durum yazısı o anki aşamayı söyler", () => {
    const at = (day: number) => new Date(Date.UTC(2027, 0, day));
    const phases = [{ type: "application" as const, startsAt: at(5), endsAt: at(10) }, { type: "jam" as const, startsAt: at(20), endsAt: at(22) }];
    expect(eventStateLabel("published", phases, at(1))).toBe("Başvurular yakında");
    expect(eventStateLabel("published", phases, at(6))).toBe("Başvurular açık");
    expect(eventStateLabel("published", phases, at(15))).toBe("Hazırlık sürüyor");
    expect(eventStateLabel("published", phases, at(21))).toBe("Yarışma sürüyor");
    expect(eventStateLabel("published", phases, at(25))).toBe("Tamamlandı");
    expect(eventStateLabel("archived", phases, at(6))).toBe("Tamamlandı");
  });
});

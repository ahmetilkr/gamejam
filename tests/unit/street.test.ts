import { describe, expect, it } from "vitest";
import { CHARACTERS } from "@/components/arcade/characters";
import { readWalker, WALKERS } from "@/components/street/walker";
import { currentStop, STOPS, stopState } from "@/modules/events/street";

const at = (day: number) => new Date(Date.UTC(2027, 0, day));
const phase = (type: "application" | "training" | "jam" | "results", from: number, to: number) => ({ type, startsAt: at(from), endsAt: at(to) });
const all = [phase("application", 2, 4), phase("training", 6, 8), phase("jam", 10, 12), phase("results", 14, 16)];
const stopAt = (day: number, phases = all) => STOPS[currentStop("published", phases, at(day))]?.name;

describe("etkinliğin sokağı", () => {
  it("durak, süren aşamayı; aradaki günlerde sıradaki işi gösterir", () => {
    expect([1, 2, 5, 7, 9, 11, 13, 15, 20].map((day) => stopAt(day))).toEqual([undefined, "Başvuru", "Kabul", "Kamp", "Takımlar", "Game Jam", "Jüri", "Jüri", "Yayın"]);
  });
  it("eksik aşama atlanır; taslak başlamamış, arşiv bitmiş sayılır", () => {
    expect(stopAt(11, [all[0], all[2]])).toBe("Game Jam");
    expect(stopAt(9, [all[0], all[2]])).toBe("Kabul");
    expect(currentStop("published", [], at(5))).toBe(-1);
    expect(currentStop("draft", all, at(11))).toBe(-1);
    const archived = currentStop("archived", all, at(3));
    expect(STOPS.map((_, i) => stopState(i, archived))).toEqual(STOPS.map(() => "past"));
  });
  it("bütün karakterlerin yürüyüşü vardır; bozuk seçimde kişiye her zaman aynı karakter düşer", () => {
    expect(WALKERS.toSorted()).toEqual(CHARACTERS.map((c) => c.id).toSorted());
    expect(readWalker("sakal", "a")).toBe("sakal");
    expect(readWalker("<script>", "a")).toBe(readWalker(undefined, "a"));
    expect(new Set("abcdefghij".split("").map((id) => readWalker(undefined, id))).size).toBe(WALKERS.length);
  });
});

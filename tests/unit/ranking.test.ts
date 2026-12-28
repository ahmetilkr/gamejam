import { describe, expect, test } from "vitest";
import { rankGames } from "@/modules/jury/results";

const criteria = [
  { id: "oynanis", minScore: "0", maxScore: "10", weight: "60" }, { id: "gorsel", minScore: "1", maxScore: "5", weight: "40" },
];
const evaluation = (gameId: string, oynanis: number, gorsel: number) => ({ gameId, scores: { oynanis: String(oynanis), gorsel: String(gorsel) } });

describe("nihai puan", () => {
  test("puanlar aralığa göre çevrilir, ağırlıkla toplanır, jürilerin ortalaması alınır", () => {
    const [first, second] = rankGames(["a", "b"], criteria, [evaluation("a", 10, 5), evaluation("a", 5, 3), evaluation("b", 5, 1)], {}, "shared");
    expect(first).toEqual({ gameId: "a", finalScore: 75, rank: 1 }); // (100 + 50) / 2
    expect(second).toEqual({ gameId: "b", finalScore: 30, rank: 2 });
  });
  test("eşitlik ayardaki ölçütle bozulur, bozulamazsa sıra paylaşılır", () => {
    const equal = [{ id: "x", minScore: "0", maxScore: "10", weight: "50" }, { id: "y", minScore: "0", maxScore: "10", weight: "50" }];
    const same = [{ gameId: "a", scores: { x: "4", y: "8" } }, { gameId: "b", scores: { x: "8", y: "4" } }, { gameId: "c", scores: { x: "1", y: "1" } }];
    expect(rankGames(["a", "b", "c"], equal, same, {}, "criterion").map((r) => [r.gameId, r.rank])).toEqual([["b", 1], ["a", 2], ["c", 3]]);
    expect(rankGames(["a", "b", "c"], equal, same, { a: 5, b: 2 }, "public_votes").map((r) => [r.gameId, r.rank])).toEqual([["a", 1], ["b", 2], ["c", 3]]);
    expect(rankGames(["a", "b", "c"], equal, same, {}, "shared").map((r) => r.rank)).toEqual([1, 1, 3]);
  });
});

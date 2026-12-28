import { describe, expect, test } from "vitest";
import { generateTeams, type Candidate } from "@/modules/teams/generator";

const people = (programmers: number, designers: number): Candidate[] => [
  ...Array.from({ length: programmers }, (_, i) => ({ id: `p${i}`, category: "programmer" as const, gradeYear: (i % 4) + 1 })),
  ...Array.from({ length: designers }, (_, i) => ({ id: `d${i}`, category: "designer" as const, gradeYear: (i % 4) + 1 })),
];
const rules = { teamCount: 8, programmersPerTeam: 2, designersPerTeam: 1 };
const shape = (members: string[]) => [members.filter((m) => m[0] === "p").length, members.filter((m) => m[0] === "d").length];

describe("takım üretimi", () => {
  test("16 programcı ve 8 tasarımcı, 8 takıma 2+1 dağılır", () => {
    for (let i = 0; i < 200; i++) {
      const teams = generateTeams(people(16, 8), rules, `tohum-${i}`);
      expect(teams).toHaveLength(8);
      for (const team of teams) expect(shape(team.memberIds)).toEqual([2, 1]);
      expect(new Set(teams.flatMap((t) => t.memberIds)).size).toBe(24);
    }
  });
  test("aynı tohum aynı, farklı tohum farklı sonuç verir", () => {
    expect(generateTeams(people(16, 8), rules, "a")).toEqual(generateTeams(people(16, 8), rules, "a"));
    expect(generateTeams(people(16, 8), rules, "a")).not.toEqual(generateTeams(people(16, 8), rules, "b"));
  });
  test("üst sınıflar bir takımda toplanmaz", () => {
    const all = people(16, 8);
    for (let i = 0; i < 100; i++) {
      const totals = generateTeams(all, rules, `t${i}`).map((t) => t.memberIds.reduce((sum, id) => sum + all.find((p) => p.id === id)!.gradeYear, 0));
      expect(Math.max(...totals) - Math.min(...totals)).toBeLessThanOrEqual(3);
    }
  });
  test("tasarımcı veya programcı yetmezse takım üretilmez", () => {
    expect(() => generateTeams(people(16, 7), rules, "x")).toThrow("8 tasarımcı gerekiyor, 7 var");
    expect(() => generateTeams(people(3, 7), rules, "x")).toThrow("16 programcı gerekiyor, 3 var; 8 tasarımcı gerekiyor, 7 var");
    expect(() => generateTeams(people(3, 7), { ...rules, teamCount: 0 }, "x")).toThrow(/takım sayısını/);
  });
  test("artan kişiler takım boylarını en çok bir kişi farklı yapar", () => {
    const sizes = generateTeams(people(19, 10), rules, "x").map((t) => t.memberIds.length);
    expect(sizes.reduce((a, b) => a + b)).toBe(29);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBe(1);
  });
});

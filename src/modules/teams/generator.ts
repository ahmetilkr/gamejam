import { createHash } from "node:crypto";
import type { TeamDraft, TeamRules } from "@/db/schema";
import { AppError } from "@/lib/errors";

export type Candidate = { id: string; category: "programmer" | "designer"; gradeYear: number };

/** Tohumdan aynı sırayı üreten rastgele sayı kaynağı; aynı tohum aynı takımları verir. */
function seededRandom(seed: string) {
  let counter = 0;
  return () => createHash("sha256").update(`${seed}:${counter++}`).digest().readUInt32BE(0) / 2 ** 32;
}
function shuffle<T>(items: T[], random: () => number) {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** Kişi sayısı kurala yetmiyorsa takım üretilmez; eksik takım sessizce oluşmaz (26.10). */
export function assertEnoughPeople(candidates: Candidate[], rules: TeamRules) {
  const count = (category: Candidate["category"]) => candidates.filter((c) => c.category === category).length;
  if (!(rules.teamCount > 0) || rules.programmersPerTeam + rules.designersPerTeam < 1) throw new AppError("INVALID_INPUT", "Ayarlar'dan takım sayısını ve takım başına kişi sayılarını gir.");
  const problems = ([["programmer", "programcı", rules.programmersPerTeam], ["designer", "tasarımcı", rules.designersPerTeam]] as const).flatMap(([category, label, perTeam]) => {
    const needed = perTeam * rules.teamCount;
    return count(category) < needed ? [`${needed} ${label} gerekiyor, ${count(category)} var`] : [];
  });
  if (problems.length) throw new AppError("CONFLICT", `Takım kurulamadı: ${problems.join("; ")}. Takım sayısını veya dağılımı değiştir.`);
}

/**
 * Önce her takımın kural kadar üyesi dolar, artan kişiler en küçük takımlara dağılır. Her adımda kişi, sınıf
 * toplamı en düşük olan takıma gider; böylece üst sınıflar bir takımda toplanmaz (10.5).
 */
export function generateTeams(candidates: Candidate[], rules: TeamRules, seed: string): TeamDraft[] {
  assertEnoughPeople(candidates, rules);
  const random = seededRandom(seed);
  const teams = Array.from({ length: rules.teamCount }, (_, i) => ({ name: `Takım ${i + 1}`, members: [] as Candidate[], order: random() }));
  const grade = (team: (typeof teams)[number]) => team.members.reduce((sum, m) => sum + m.gradeYear, 0);
  const place = (person: Candidate, open: typeof teams, bySize: boolean) => {
    const [target] = [...open].sort((a, b) => (bySize ? a.members.length - b.members.length : 0) || grade(a) - grade(b) || a.order - b.order);
    target.members.push(person);
    target.order = random();
  };
  const extras: Candidate[] = [];
  for (const [category, perTeam] of [["programmer", rules.programmersPerTeam], ["designer", rules.designersPerTeam]] as const) {
    const mixed = shuffle(candidates.filter((c) => c.category === category), random);
    const needed = perTeam * rules.teamCount;
    extras.push(...mixed.slice(needed));
    for (const person of mixed.slice(0, needed).sort((a, b) => b.gradeYear - a.gradeYear)) {
      place(person, teams.filter((t) => t.members.filter((m) => m.category === category).length < perTeam), false);
    }
  }
  for (const person of extras) place(person, teams, true);
  return teams.map((t) => ({ name: t.name, memberIds: t.members.map((m) => m.id) }));
}

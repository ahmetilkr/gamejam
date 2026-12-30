import { describe, expect, it } from "vitest";
import { CHARACTERS, STATS } from "@/components/arcade/characters";
import { Fight, type FightEvent } from "@/components/arcade/fight";

/** Aynı tohum aynı dövüşü verir. */
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const run = (fight: Fight, seconds: number, each?: () => void) => { for (let t = 0; t < seconds; t += 1 / 60) { each?.(); fight.step(1 / 60); } };

/** Bütün özellikleri 3 olan karakteri iki yana koyar; kurallar böyle yalın ölçülür. */
const startEven = (fight: Fight, player: 0 | 1) => {
  fight.startMatch(player, "pembe-sac");
  for (const f of fight.fighters) Object.assign(f, { character: CHARACTERS[0], maxHealth: 100, health: 100 });
};

describe("ana sayfadaki dövüş oyunu", () => {
  it("bilgisayar iki dövüşçüyü de oynatır, maç biter ve yenisi başlar", () => {
    const events: FightEvent[] = [];
    const fight = new Fight(200, (e) => events.push(e), seeded(7));
    run(fight, 240, () => {
      for (const f of fight.fighters) {
        expect(f.health).toBeGreaterThanOrEqual(0);
        expect(f.health).toBeLessThanOrEqual(f.maxHealth);
        expect(f.energy).toBeLessThanOrEqual(100);
        expect(f.x).toBeGreaterThan(200);
        expect(f.x).toBeLessThan(616);
      }
    });
    const knockouts = events.filter((e) => e.type === "knockout");
    expect(knockouts.some((e) => e.isMatchOver)).toBe(true);
    expect(events.filter((e) => e.type === "round" && e.round === 1).length).toBeGreaterThan(0);
    expect(Math.max(...events.map((e) => (e.type === "round" ? e.round : 0)))).toBeLessThanOrEqual(5);
  });

  it("oyuncunun vuruşu yakındaki rakibin canını azaltır, uzaktakine değmez", () => {
    const hitFrom = (distance: number) => {
      const fight = new Fight(300, undefined, () => 0.99);
      startEven(fight, 0);
      run(fight, 1.2);
      const [me, other] = fight.fighters;
      Object.assign(other, { x: me.x + distance, thinkTime: 60, keys: {} });
      fight.attack("heavy");
      run(fight, 0.5);
      return other.health;
    };
    expect(hitFrom(40)).toBe(89);
    expect(hitFrom(120)).toBe(100);
  });

  it("geri basan dövüşçü korunur ve az hasar alır", () => {
    const fight = new Fight(300, undefined, () => 0.99);
    startEven(fight, 0);
    run(fight, 1.2);
    const [me, other] = fight.fighters;
    Object.assign(other, { x: me.x + 40, thinkTime: 60, keys: { right: true } });
    fight.attack("light");
    run(fight, 0.3);
    expect(other.health).toBe(99);
  });

  it("raunt başlamadan vuruş yapılamaz; enerji yetmezse özel hareket güçlü vuruşa döner", () => {
    const fight = new Fight(300, undefined, () => 0.99);
    startEven(fight, 1);
    fight.attack("light");
    expect(fight.fighters[1].state).toBe("idle");
    run(fight, 1.2);
    fight.fighters[1].energy = 10;
    fight.attack("special");
    expect(fight.fighters[1].state).toBe("heavy");
  });

  it("süre dolunca canı çok olan kazanır, eşitlikte kazanan olmaz", () => {
    const finish = (health: number) => {
      const events: FightEvent[] = [];
      const fight = new Fight(300, (e) => events.push(e), () => 0.99);
      startEven(fight, 0);
      run(fight, 1.2);
      Object.assign(fight.fighters[1], { health, thinkTime: 60 });
      fight.secondsLeft = 0.01;
      run(fight, 0.1);
      return events.find((e) => e.type === "knockout");
    };
    expect(finish(60)).toMatchObject({ winner: 0, isMatchOver: false });
    expect(finish(100)).toMatchObject({ winner: null });
  });

  it("on karakterin özellik toplamı eşittir; seçilen karakter seçilen rolde başlar, rakip başkası olur", () => {
    expect(CHARACTERS).toHaveLength(10);
    expect(new Set(CHARACTERS.map((c) => STATS.reduce((sum, { key }) => sum + c[key], 0)))).toEqual(new Set([12]));
    for (const role of [0, 1] as const) for (const { id } of CHARACTERS) {
      const fight = new Fight(300, undefined, seeded(5));
      fight.startMatch(role, id);
      expect(fight.fighters[role].character.id).toBe(id);
      expect(fight.fighters[1 - role].character.id).not.toBe(id);
    }
  });

  it("özellikler dövüşü değiştirir", () => {
    const damageOf = (id: "sakal" | "kulaklik") => {
      const fight = new Fight(300, undefined, () => 0.99);
      fight.startMatch(0, id);
      run(fight, 1.2);
      const [me, other] = fight.fighters;
      Object.assign(other, { character: CHARACTERS[0], maxHealth: 100, health: 100, x: me.x + 40, thinkTime: 60, keys: {} });
      fight.attack("heavy");
      run(fight, 0.7);
      return { damage: 100 - other.health, maxHealth: me.maxHealth };
    };
    const [strong, fast] = [damageOf("sakal"), damageOf("kulaklik")];
    expect(strong.damage).toBeGreaterThan(fast.damage);
    expect(strong.maxHealth).toBeGreaterThan(fast.maxHealth);
  });

  it("hiçbir karakter açık ara güçlü ya da zayıf değildir", () => {
    for (const { id } of CHARACTERS) {
      let wins = 0;
      const matches = 120;
      for (let i = 0; i < matches; i++) {
        let winner: number | null = null;
        const fight = new Fight(200, (e) => { if (e.type === "knockout" && e.isMatchOver) winner ??= e.winner; }, seeded(1000 + i * 977));
        fight.startMatch(null, id);
        for (let t = 0; t < 60 * 300 && winner === null; t++) fight.step(1 / 60);
        if (winner === 0) wins++;
      }
      expect(wins / matches, id).toBeGreaterThan(0.3);
      expect(wins / matches, id).toBeLessThan(0.7);
    }
  }, 30_000);
});

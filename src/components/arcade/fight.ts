/**
 * Dövüşün kuralları. Çizim ve tarayıcı bilgisi içermez; `step` ile ilerler, bu yüzden testte de çalışır.
 * Uzunluk birimi piksel, zaman birimi saniyedir. `y` ayakların yerden yüksekliğidir.
 */
import { CHARACTERS, type Character, type CharacterId } from "./characters";

export const STAGE_WIDTH = 816;
export const STAGE_CENTER = 408;
const REACH_FROM_CENTER = 185;
const ROUND_SECONDS = 48;
const ROUNDS_TO_WIN = 2;
const SPECIAL_COST = 40;
const GRAVITY = 720;

export type MoveName = "light" | "heavy" | "air" | "special";
type FighterState = "idle" | "hurt" | "down" | "win" | MoveName;
export type Direction = "left" | "right" | "up";
export type Phase = "intro" | "fight" | "over";
/** Soldaki 0 Tasarımcı, sağdaki 1 Programcı. Rol, özel atışın türünü belirler. */
export type PlayerIndex = 0 | 1;

type Move = { seconds: number; hit?: { from: number; to: number; range: number; damage: number; push: number } };
const MOVES: Record<MoveName, Move> = {
  light: { seconds: 0.27, hit: { from: 0.06, to: 0.17, range: 44, damage: 5, push: 70 } },
  heavy: { seconds: 0.5, hit: { from: 0.2, to: 0.36, range: 50, damage: 11, push: 170 } },
  air: { seconds: 0.4, hit: { from: 0.06, to: 0.28, range: 42, damage: 8, push: 130 } },
  special: { seconds: 0.62 },
};
const characterOf = (id: CharacterId): Character => CHARACTERS.find((c) => c.id === id)!;
/** Özellik 3 iken 1, her basamakta `step` kadar değişir. */
const scale = (stat: number, step: number) => 1 + (stat - 3) * step;
const maxHealthOf = (c: Character) => Math.round(100 * scale(c.health, 0.05));
const isMove = (state: FighterState): state is MoveName => Object.hasOwn(MOVES, state);

const SPARKS = { guard: ["#35e0ee", "#ffffff"], hit: ["#ffffff", "#ffe36b", "#ff7a3c"], shots: [["#ff4f9e", "#35e0ee", "#ffe36b"], ["#4be3a4", "#ffffff"]] };

export type Fighter = {
  character: Character & { id: CharacterId }; maxHealth: number;
  x: number; y: number; speedX: number; speedY: number; facing: 1 | -1; state: FighterState; stateTime: number;
  health: number; energy: number; wins: number; combo: number; comboTime: number; flash: number; cooldown: number;
  hasConnected: boolean; isGuarding: boolean; keys: Partial<Record<Direction, boolean>>; thinkTime: number;
};
export type Particle = { x: number; y: number; speedX: number; speedY: number; life: number; lifetime: number; color: string; size: number; burst?: number };
export type Shot = { x: number; y: number; facing: 1 | -1; owner: PlayerIndex };
export type FightEvent = { type: "round"; round: number } | { type: "fight" } | { type: "knockout"; winner: PlayerIndex | null; isMatchOver: boolean };

const createFighter = (): Fighter => ({
  character: CHARACTERS[0], maxHealth: 100,
  x: 0, y: 0, speedX: 0, speedY: 0, facing: 1, state: "idle", stateTime: 0, health: 100, energy: SPECIAL_COST, wins: 0, combo: 0, comboTime: 0,
  flash: 0, cooldown: 0, hasConnected: false, isGuarding: false, keys: {}, thinkTime: 0,
});
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export class Fight {
  readonly fighters: [Fighter, Fighter] = [createFighter(), createFighter()];
  particles: Particle[] = [];
  shots: Shot[] = [];
  phase: Phase = "intro";
  time = 0;
  secondsLeft = ROUND_SECONDS;
  camera = STAGE_CENTER;
  shake = 0;
  /** Oyuncunun yönettiği dövüşçü; boşsa ikisini de bilgisayar oynatır. */
  player: PlayerIndex | null = null;
  private round = 1;
  private phaseTime = 0;
  private freeze = 0;
  private roundWinner: PlayerIndex | null = null;

  /** `viewWidth` ekrana sığan genişliktir: iki dövüşçü hep birlikte görünür. */
  constructor(public viewWidth: number, private onEvent: (event: FightEvent) => void = () => {}, private random: () => number = Math.random) {
    this.startMatch(null);
  }

  /** Oyuncunun seçtiği dövüşçü başlar; rakip, ötekilerin arasından rastgele gelir. */
  startMatch(player: PlayerIndex | null, chosen?: CharacterId) {
    this.player = player;
    this.round = 1;
    const mine = chosen ?? this.pickCharacter();
    const rival = this.pickCharacter(mine);
    this.fighters.forEach((f, i) => {
      const character = characterOf(i === (player ?? 0) ? mine : rival);
      Object.assign(f, { character, maxHealth: maxHealthOf(character), wins: 0, energy: SPECIAL_COST });
    });
    this.startRound();
  }

  private pickCharacter(except?: CharacterId) {
    const others = CHARACTERS.filter((c) => c.id !== except);
    return others[Math.floor(this.random() * others.length)].id;
  }

  private startRound() {
    this.fighters.forEach((f, i) => Object.assign(f, {
      x: STAGE_CENTER + (i === 0 ? -1 : 1) * Math.min(62, this.viewWidth * 0.27), y: 0, speedX: 0, speedY: 0, facing: i === 0 ? 1 : -1,
      state: "idle", stateTime: 0, health: f.maxHealth, energy: Math.max(f.energy, f.character.perk.startEnergy ?? 0), combo: 0, comboTime: 0, flash: 0, cooldown: 0, isGuarding: false, keys: {}, thinkTime: 0,
    }));
    this.shots = [];
    this.secondsLeft = ROUND_SECONDS;
    this.setPhase("intro");
    this.onEvent({ type: "round", round: this.round });
  }

  /** Hareketsiz görünüm için tek kare: tekme anı. */
  pose() {
    const [a, b] = this.fighters;
    Object.assign(a, { state: "heavy", stateTime: 0.3, x: STAGE_CENTER - 20 });
    Object.assign(b, { state: "hurt", stateTime: 0, x: STAGE_CENTER + 18 });
    this.time = 6;
  }

  private setPhase(phase: Phase) {
    this.phase = phase;
    this.phaseTime = 0;
  }

  private endRound(winner: PlayerIndex | null) {
    this.setPhase("over");
    this.roundWinner = winner;
    if (winner !== null) this.fighters[winner].wins++;
    this.onEvent({ type: "knockout", winner, isMatchOver: this.isMatchOver() });
  }
  private isMatchOver = () => this.fighters.some((f) => f.wins >= ROUNDS_TO_WIN);

  setKey(direction: Direction, isDown: boolean) {
    if (this.player !== null) this.fighters[this.player].keys[direction] = isDown;
  }
  releaseKeys() {
    if (this.player !== null) this.fighters[this.player].keys = {};
  }
  attack(move: Exclude<MoveName, "air">) {
    if (this.player !== null && this.phase === "fight") this.startMove(this.fighters[this.player], move);
  }

  private startMove(f: Fighter, wanted: MoveName) {
    if (f.state !== "idle" || f.cooldown > 0) return;
    let move = wanted;
    const cost = f.character.perk.specialCost ?? SPECIAL_COST;
    if (move === "special" && f.energy < cost) move = "heavy";
    if (f.y > 0) move = "air";
    if (move === "special") f.energy -= cost;
    Object.assign(f, { state: move, stateTime: 0, hasConnected: false });
    if (move !== "air") f.speedX = f.facing * (move === "heavy" && f.character.body === "strong" ? 120 : 20);
  }

  private jump(f: Fighter) {
    if (f.y > 0 || f.state !== "idle") return;
    f.y = 0.1;
    f.speedY = (this.player === null ? 165 : 250) * scale(f.character.jump, 0.08);
    f.speedX = f.keys.right ? 95 : f.keys.left ? -95 : 0;
  }

  private spark(x: number, y: number, count: number, colors: readonly string[], speed: number) {
    for (let i = 0; i < count; i++) {
      const angle = this.random() * Math.PI * 2;
      const v = speed * (0.3 + this.random());
      this.particles.push({ x, y, speedX: Math.cos(angle) * v, speedY: Math.sin(angle) * v + 30, life: 0.25 + this.random() * 0.3, lifetime: 0.5, color: colors[i % colors.length], size: this.random() > 0.6 ? 3 : 2 });
    }
  }

  private hit(attacker: Fighter, target: Fighter, baseDamage: number, push: number, x: number, y: number) {
    const { perk } = attacker.character;
    const damage = baseDamage * scale(attacker.character.power, 0.06);
    const isHeavy = baseDamage > 9;
    const isBlocked = target.isGuarding && target.y === 0 && !isMove(target.state);
    if (isBlocked) this.spark(x, y, 6, SPARKS.guard, 70);
    else {
      Object.assign(target, { state: "hurt", stateTime: 0 });
      attacker.combo++;
      attacker.comboTime = 1.1;
      attacker.energy = Math.min(100, attacker.energy + 12 * (perk.energyGain ?? 1));
      attacker.health = Math.min(attacker.maxHealth, attacker.health + (perk.heal ?? 0));
      this.spark(x, y, isHeavy ? 20 : 11, SPARKS.hit, isHeavy ? 170 : 120);
      this.particles.push({ x, y, speedX: 0, speedY: 0, life: 0.12, lifetime: 0.12, color: "#ffffff", size: 1, burst: isHeavy ? 20 : 13 });
      this.shake = isHeavy ? 5 : 2.5;
    }
    target.health = Math.max(0, target.health - damage * (isBlocked ? (target.character.perk.guardDamage ?? 0.2) : 1));
    target.speedX = attacker.facing * push * (isBlocked ? 0.6 : 1);
    target.flash = 0.12;
    this.freeze = isBlocked ? 0.03 : isHeavy ? 0.11 : 0.06;
    if (target.health <= 0 && this.phase === "fight") {
      Object.assign(target, { state: "down", stateTime: 0, y: 1, speedY: 130, speedX: attacker.facing * 120 });
      this.freeze = 0.28;
      this.shake = 8;
      this.endRound(attacker === this.fighters[0] ? 0 : 1);
    }
  }

  /** Bilgisayarın kararı; insana karşı daha seyrek ve daha yumuşak saldırır. */
  private think(f: Fighter, other: Fighter, dt: number) {
    f.thinkTime -= dt;
    if (f.thinkTime > 0) return;
    const skill = this.player === null ? 1 : 0.62;
    const distance = Math.abs(other.x - f.x);
    const chance = this.random();
    const [forward, back]: Direction[] = f.facing > 0 ? ["right", "left"] : ["left", "right"];
    const jumpForward = () => { f.keys[forward] = true; this.jump(f); };
    f.keys = {};
    f.thinkTime = 0.16 + (this.random() * 0.3) / skill;
    if (isMove(other.state) && distance < 62 && chance < 0.4 * skill) { f.keys[back] = true; f.thinkTime = 0.3; }
    else if (distance < 46) {
      if (chance < 0.42 * skill + 0.1) this.startMove(f, "light");
      else if (chance < 0.72) this.startMove(f, "heavy");
      else if (chance < 0.85) f.keys[back] = true;
      else jumpForward();
    } else if (distance < 90) {
      if (chance < 0.55) f.keys[forward] = true;
      else if (chance < 0.68) jumpForward();
      else if (chance < 0.8) this.startMove(f, "special");
      else if (chance < 0.9) f.keys[back] = true;
    } else if (chance < 0.2 && f.energy >= (f.character.perk.specialCost ?? SPECIAL_COST)) this.startMove(f, "special");
    else f.keys[forward] = true;
  }

  step(dt: number) {
    this.time += dt;
    this.phaseTime += dt;
    this.shake = Math.max(0, this.shake - dt * 22);
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.speedX * dt;
      p.y += p.speedY * dt;
      if (!p.burst) p.speedY -= 300 * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    // Vuruş anında dövüş çok kısa süre donar; darbe böyle hissedilir.
    if (this.freeze > 0) { this.freeze -= dt; return; }

    if (this.phase === "intro" && this.phaseTime > 1.1) { this.setPhase("fight"); this.onEvent({ type: "fight" }); }
    if (this.phase === "over") {
      const winner = this.roundWinner === null ? null : this.fighters[this.roundWinner];
      if (this.phaseTime > 0.5 && winner?.state === "idle") Object.assign(winner, { state: "win", stateTime: 0 });
      if (this.phaseTime > 3.4) {
        if (this.isMatchOver()) this.startMatch(this.player, this.player === null ? undefined : this.fighters[this.player].character.id);
        else { this.round++; this.startRound(); }
      }
    }
    if (this.phase === "fight") {
      this.secondsLeft = Math.max(0, this.secondsLeft - dt * (this.player === null ? 1.4 : 1));
      if (this.secondsLeft === 0) {
        const [a, b] = this.fighters;
        const [left, right] = [a.health / a.maxHealth, b.health / b.maxHealth];
        this.endRound(left === right ? null : left > right ? 0 : 1);
      }
    }
    this.stepFighter(0, dt);
    this.stepFighter(1, dt);
    this.separate();
    this.stepShots(dt);
    const [a, b] = this.fighters;
    const target = clamp((a.x + b.x) / 2, this.viewWidth / 2 + 6, STAGE_WIDTH - this.viewWidth / 2 - 6);
    this.camera += (target - this.camera) * Math.min(1, dt * 4);
  }

  private stepFighter(index: PlayerIndex, dt: number) {
    const f = this.fighters[index];
    const other = this.fighters[1 - index];
    // Hızlı karakter yalnız çabuk yürümez, vuruşunu da çabuk bitirir.
    f.stateTime += dt * (isMove(f.state) ? scale(f.character.speed, 0.08) : 1);
    f.flash = Math.max(0, f.flash - dt);
    f.cooldown = Math.max(0, f.cooldown - dt);
    f.comboTime -= dt;
    if (f.comboTime < 0) f.combo = 0;
    if (this.phase !== "fight") f.keys = {};
    else if (index !== this.player) this.think(f, other, dt);

    if (isMove(f.state) && f.stateTime > MOVES[f.state].seconds) Object.assign(f, { state: "idle", stateTime: 0, cooldown: 0.05 });
    if (f.state === "hurt" && f.stateTime > (f.character.perk.hurtSeconds ?? 0.3)) Object.assign(f, { state: "idle", stateTime: 0 });

    if (f.state === "idle" && f.y === 0) {
      f.facing = other.x > f.x ? 1 : -1;
      const direction = (f.keys.right ? 1 : 0) - (f.keys.left ? 1 : 0);
      f.speedX = direction * (direction === f.facing ? 82 : 62) * scale(f.character.speed, 0.09);
      f.isGuarding = direction === -f.facing;
      if (f.keys.up) this.jump(f);
    } else if (f.y === 0) f.speedX *= Math.exp(-dt * 7);

    if (f.y > 0 || f.speedY > 0) {
      f.y += f.speedY * dt;
      f.speedY -= GRAVITY * dt;
      if (f.y <= 0) {
        f.y = 0;
        f.speedY = 0;
        if (f.state === "air") f.state = "idle";
        for (let i = 0; i < 5; i++) this.particles.push({ x: f.x + this.random() * 16 - 8, y: 1, speedX: this.random() * 50 - 25, speedY: 20 + this.random() * 30, life: 0.25, lifetime: 0.3, color: "#a9d4e8", size: 1 });
      }
    }
    f.x = clamp(f.x + f.speedX * dt, Math.max(STAGE_CENTER - REACH_FROM_CENTER, other.x - this.viewWidth + 48), Math.min(STAGE_CENTER + REACH_FROM_CENTER, other.x + this.viewWidth - 48));

    if (!isMove(f.state) || f.hasConnected) return;
    const { hit } = MOVES[f.state];
    const { perk } = f.character;
    if (hit && f.stateTime > hit.from && f.stateTime < hit.to) {
      const distance = (other.x - f.x) * f.facing;
      if (distance > 0 && distance < hit.range + (perk.reach ?? 0) && Math.abs(other.y - f.y) < 44 && other.state !== "down" && this.phase === "fight") {
        f.hasConnected = true;
        const isHeavy = f.state === "heavy";
        const damage = f.state === "air" ? hit.damage * scale(f.character.jump, 0.07) * (perk.airDamage ?? 1) : hit.damage;
        this.hit(f, other, damage, hit.push * (isHeavy ? (perk.heavyPush ?? 1) : 1), f.x + f.facing * Math.min(distance, 30), 34 + f.y * 0.7);
      }
    }
    if (f.state === "special" && f.stateTime > 0.24) {
      f.hasConnected = true;
      this.shots.push({ x: f.x + f.facing * 30, y: 38, facing: f.facing, owner: index });
    }
  }

  /** Dövüşçüler birbirinin içinden geçmez. */
  private separate() {
    const [a, b] = this.fighters;
    const gap = b.x - a.x;
    if (Math.abs(gap) >= 25 || Math.abs(a.y - b.y) >= 40 || a.state === "down" || b.state === "down") return;
    const push = ((25 - Math.abs(gap)) / 2) * (gap < 0 ? -1 : 1);
    a.x -= push;
    b.x += push;
  }

  private stepShots(dt: number) {
    this.shots = this.shots.filter((shot) => {
      const target = this.fighters[1 - shot.owner];
      const colors = SPARKS.shots[shot.owner];
      shot.x += shot.facing * 170 * (this.fighters[shot.owner].character.perk.shotSpeed ?? 1) * dt;
      if (this.random() < 0.6) this.particles.push({ x: shot.x - shot.facing * 6, y: shot.y + this.random() * 8 - 4, speedX: -shot.facing * 20, speedY: 0, life: 0.3, lifetime: 0.3, color: colors[Math.floor(this.random() * colors.length)], size: 2 });
      if (Math.abs(target.x - shot.x) < 14 && target.y < 30 && target.state !== "down" && this.phase === "fight") {
        this.hit(this.fighters[shot.owner], target, 14, 190, target.x, shot.y);
        this.spark(target.x, shot.y, 14, colors, 150);
        return false;
      }
      return Math.abs(shot.x - this.camera) < this.viewWidth;
    });
  }
}

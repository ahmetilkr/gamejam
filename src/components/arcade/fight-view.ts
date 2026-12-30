import type { Fight, Fighter } from "./fight";
import type { ArcadeImages } from "./images";
import { glow, type Street, type View } from "./street";

const FRAME = { width: 96, height: 63 };
const AGILE_ROWS = { idle: 0, walk: 1, jump: 2, jab: 3, punch: 4, kick: 5, airKick: 6, hurt: 7 } as const;
const STRONG_ROWS = { idle: 0, walk: 1, punch: 2, hurt: 3 } as const;

/** Dövüşçünün durumuna karşılık gelen çizim karesi. */
function agileFrame(f: Fighter): [keyof typeof AGILE_ROWS, number] {
  const t = f.stateTime;
  if (f.state === "down") return ["hurt", 1];
  if (f.state === "hurt") return ["hurt", t < 0.12 ? 0 : 1];
  if (f.state === "light") return ["jab", t < 0.06 ? 0 : t < 0.17 ? 1 : 2];
  if (f.state === "heavy") return ["kick", Math.min(4, Math.floor(t / 0.085))];
  if (f.state === "special") return ["punch", t < 0.2 ? 0 : t < 0.36 ? 1 : 2];
  if (f.state === "air") return ["airKick", Math.min(2, Math.floor(t / 0.09))];
  if (f.y > 0) return ["jump", f.speedY > 70 ? 2 : 3];
  if (f.state === "win") return ["jump", 0];
  if (Math.abs(f.speedX) > 8) return ["walk", Math.floor(f.speedX * f.facing > 0 ? t * 13 : 9999 - t * 13) % 10];
  return ["idle", Math.floor(t * 7) % 4];
}
function strongFrame(f: Fighter): [keyof typeof STRONG_ROWS, number] {
  const t = f.stateTime;
  if (f.state === "down") return ["hurt", t < 0.35 ? 2 : 3];
  if (f.state === "hurt") return ["hurt", 1];
  if (f.state === "light") return ["punch", t < 0.08 ? 1 : 2];
  if (f.state === "heavy" || f.state === "special") return ["punch", t < 0.24 ? 1 : 2];
  if (f.state === "air") return ["punch", 2];
  if (f.y > 0) return ["walk", 2];
  if (Math.abs(f.speedX) > 8) return ["walk", Math.floor(t * 8) % 4];
  return ["idle", Math.floor(t * 7) % 4];
}

// Uçan toplar: Tasarımcı'nın renk topu ve Programcı'nın "</>" işareti. Her harf bir renktir.
const SHOT_ART = [
  [".kkkkkk.", "kprrooyk", "kprrooyk", "kbb..yyk", "kbb..ggk", "kvbttggk", "kvvbttgk", ".kkkkkk."],
  ["..kw....wk..", ".kw..kw..wk.", "kw...kw...wk", ".kw.kw...wk.", "..kwkw..wk.."],
];
const SHOT_COLORS: Record<string, string> = { k: "#10082e", p: "#ff4f9e", r: "#ff5a4d", o: "#ffa126", y: "#ffe36b", g: "#4be36f", t: "#35e0ee", b: "#4a7dff", v: "#a05cff", w: "#7dffc4" };

export function drawFight(view: View, street: Street, fight: Fight, images: ArcadeImages) {
  const { context: c, width, floor } = view;
  const left = Math.round(view.camera - width / 2);

  function sprite(index: number, x: number, y: number, alpha: number, isReflection = false) {
    const f = fight.fighters[index];
    const isAgile = f.character.body === "agile";
    const [name, column] = isAgile ? agileFrame(f) : strongFrame(f);
    const row = isAgile ? AGILE_ROWS[name as keyof typeof AGILE_ROWS] : STRONG_ROWS[name as keyof typeof STRONG_ROWS];
    c.save();
    c.translate(Math.round(x), Math.round(y));
    c.globalAlpha = alpha;
    c.scale(f.facing, isReflection ? -1 : 1);
    if (isAgile && f.state === "down") { const fall = Math.min(1, f.stateTime / 0.4); c.translate(-8 * fall, -8 * fall); c.rotate((-Math.PI / 2) * fall); }
    c.drawImage(images.fighters[f.character.id], column * FRAME.width, row * FRAME.height, FRAME.width, FRAME.height, isAgile ? -45 : -51, -FRAME.height, FRAME.width, FRAME.height);
    c.restore();
  }

  c.imageSmoothingEnabled = false;
  const jolt = (amount: number) => (fight.shake ? Math.round((Math.random() - 0.5) * fight.shake * amount) : 0);
  c.setTransform(1, 0, 0, 1, jolt(1), jolt(0.7));
  street.drawBack(view);

  // Vuran öndedir.
  const order = ["idle", "hurt", "down", "win"].includes(fight.fighters[0].state) ? [0, 1] : [1, 0];
  for (const i of order) {
    const f = fight.fighters[i];
    sprite(i, f.x - left, floor + 2 + f.y * 0.9, 0.2, true);
    c.fillStyle = "rgba(2,2,20,.45)";
    c.beginPath(); c.ellipse(f.x - left, floor, Math.max(5, f.state === "down" ? 30 : 15 - f.y * 0.06), 3, 0, 0, 7); c.fill();
  }
  for (const i of order) {
    const f = fight.fighters[i];
    const [x, y] = [f.x - left, floor - f.y];
    if (f.state === "heavy" && f.character.body === "strong" && f.stateTime > 0.2) for (let trail = 1; trail < 4; trail++) sprite(i, x - f.facing * trail * 9, y, 0.2 / trail);
    sprite(i, x, y, 1);
    if (f.flash > 0.04) { c.globalCompositeOperation = "lighter"; sprite(i, x, y, 0.9); sprite(i, x, y, 0.7); c.globalCompositeOperation = "source-over"; }
    if (f.isGuarding && f.y === 0 && f.flash) { c.strokeStyle = "#8ff4ff"; c.beginPath(); c.arc(x + f.facing * 10, floor - 28, 20, f.facing > 0 ? -1.1 : 2, f.facing > 0 ? 1.1 : 4.2); c.stroke(); }
  }

  for (const shot of fight.shots) {
    const art = SHOT_ART[shot.owner];
    const [x, y] = [shot.x - left, floor - shot.y];
    c.globalCompositeOperation = "lighter"; glow(c, x, y, 34, shot.owner ? "60,255,170" : "255,80,170", 0.6); c.globalCompositeOperation = "source-over";
    art.forEach((line, j) => [...line].forEach((key, i) => {
      if (key === ".") return;
      c.fillStyle = SHOT_COLORS[key];
      c.fillRect(Math.round(x - line.length) + i * 2, Math.round(y - art.length) + j * 2, 2, 2);
    }));
  }
  for (const p of fight.particles) {
    const [x, y] = [p.x - left, floor - p.y];
    if (p.burst) {
      c.globalCompositeOperation = "lighter"; glow(c, x, y, p.burst * 2, "255,220,140", 0.9); c.globalCompositeOperation = "source-over";
      const size = Math.floor((p.burst * p.life) / p.lifetime);
      c.fillStyle = "#ffffff"; c.fillRect(Math.floor(x - size), Math.floor(y - 1), size * 2, 3); c.fillRect(Math.floor(x - 1), Math.floor(y - size * 0.7), 3, size * 1.4);
    } else { c.fillStyle = p.color; c.fillRect(Math.floor(x), Math.floor(y), p.size, p.size); }
  }
  street.drawFront(view);
}

/** Atari ekranı küçükken can çubukları tuvale çizilir; oyun büyüyünce yerini yazılı gösterge alır. */
export function drawSmallBars({ context: c, width }: View, fight: Fight) {
  const w = Math.floor(width * 0.4);
  fight.fighters.forEach((f, i) => {
    const x = i ? width - w - 6 : 6;
    const filled = Math.floor((w * f.health) / f.maxHealth);
    const start = i ? x + w - filled : x;
    c.fillStyle = "#ffffff"; c.fillRect(x - 1, 5, w + 2, 8);
    c.fillStyle = "#1a0f3d"; c.fillRect(x, 6, w, 6);
    c.fillStyle = "#ffa126"; c.fillRect(start, 6, filled, 6);
    c.fillStyle = "#ffe36b"; c.fillRect(start, 6, filled, 3);
  });
}

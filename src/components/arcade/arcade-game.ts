import { drawCabinet } from "./cabinet";
import type { CharacterId } from "./characters";
import { Fight, STAGE_CENTER, type Direction, type FightEvent, type PlayerIndex } from "./fight";
import { drawFight, drawSmallBars } from "./fight-view";
import { FIGHTER_SHEETS, loadArcadeImages, type ArcadeImages } from "./images";
import { createStreet, glow, type Street } from "./street";

export const PLAYER_NAMES = ["Tasarımcı", "Programcı"] as const;
/** attract: makinenin ekranında kendi kendine oynar; choose: rol ve karakter seçimi; play: kişi oynar. */
export type Mode = "attract" | "choose" | "play";
type AttackKey = "light" | "heavy" | "special";
export type Control = Direction | AttackKey;

const KEYS: Record<string, Control> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", KeyA: "light", KeyS: "heavy", KeyD: "special" };
const isDirection = (control: Control): control is Direction => control === "left" || control === "right" || control === "up";
const BACKDROP_FPS = 12;
/** Sekme geri geldiğinde veya kare atlandığında dövüş ileri sıçramaz. */
const MAX_STEP = 0.034;

type Parts = { fight: HTMLCanvasElement; street: HTMLCanvasElement; cabinet: HTMLCanvasElement; hud: HTMLElement; announcement: HTMLElement };

/** Tuvalleri, saati ve klavyeyi yönetir. React yalnızca düğmeleri ve kipi bilir. */
export class ArcadeGame {
  private images?: ArcadeImages;
  private street?: Street;
  private fight = new Fight(200, (event) => this.announce(event));
  private mode: Mode = "attract";
  private isDay = true;
  private isPaused = false;
  private isVisible = true;
  private isDisposed = false;
  private frame = 0;
  private lastTime = 0;
  private lastBackdrop = -1;
  private fightView = { width: 200, height: 138, floor: 100 };
  private backdrop = { width: 0, height: 0 };
  private announcementTimer?: ReturnType<typeof setTimeout>;
  private readonly cleanups: (() => void)[] = [];

  constructor(private readonly parts: Parts) {}

  async start() {
    this.images = await loadArcadeImages();
    if (this.isDisposed) return;
    this.street = createStreet(this.images);
    const resize = new ResizeObserver(() => this.resize());
    resize.observe(this.parts.fight);
    resize.observe(this.parts.street);
    const visibility = new IntersectionObserver(([entry]) => { this.isVisible = entry.isIntersecting; this.run(); });
    visibility.observe(this.parts.fight);
    const onKeyDown = (e: KeyboardEvent) => {
      const control = KEYS[e.code];
      if (this.mode !== "play" || !control || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      if (!e.repeat) this.press(control, true);
    };
    const onKeyUp = (e: KeyboardEvent) => { const control = KEYS[e.code]; if (control) this.press(control, false); };
    const onBlur = () => this.fight.releaseKeys();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    this.cleanups.push(() => resize.disconnect(), () => visibility.disconnect(), () => {
      window.removeEventListener("keydown", onKeyDown); window.removeEventListener("keyup", onKeyUp); window.removeEventListener("blur", onBlur);
    });
    this.resize();
    // Sayfa açıldığında dövüş başlamış görünür.
    if (this.isPaused) this.fight.pose();
    else for (let i = 0; i < 90; i++) this.fight.step(0.02);
    this.draw();
    this.run();
  }

  dispose() {
    this.isDisposed = true;
    cancelAnimationFrame(this.frame);
    clearTimeout(this.announcementTimer);
    for (const cleanup of this.cleanups) cleanup();
  }

  setDay(isDay: boolean) { this.isDay = isDay; this.draw(); }
  setPaused(isPaused: boolean) { this.isPaused = isPaused; this.run(); }

  setMode(mode: Mode, player: PlayerIndex | null = null, character?: CharacterId) {
    this.mode = mode;
    this.parts.announcement.replaceChildren();
    this.resize();
    this.fight.startMatch(player, character);
    if (mode !== "play" && this.isPaused) this.fight.pose();
    this.draw();
    this.run();
  }

  press(control: Control, isDown: boolean) {
    if (isDirection(control)) this.fight.setKey(control, isDown);
    else if (isDown) this.fight.attack(control);
  }

  /** Animasyonu durduran kişi yine de oynayabilir; oyunu kendisi açmıştır. */
  private isRunning = () => !this.isDisposed && this.street !== undefined && this.isVisible && (this.mode === "play" || !this.isPaused);
  private run() {
    cancelAnimationFrame(this.frame);
    if (!this.isRunning()) return;
    this.lastTime = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }
  private tick = (now: number) => {
    this.fight.step(Math.min(MAX_STEP, Math.max(0, (now - this.lastTime) / 1000)));
    this.lastTime = now;
    this.draw(false);
    this.frame = requestAnimationFrame(this.tick);
  };

  /** Tuval düşük çözünürlükte çizilir, CSS büyütür; piksel görünümü ve hız buradan gelir. */
  private resize() {
    const { fight, street } = this.parts;
    const box = { width: fight.clientWidth, height: fight.clientHeight };
    if (!box.width || !box.height) return;
    const isExpanded = this.mode !== "attract";
    const isPhone = box.width < 600;
    const scale = !isExpanded ? Math.max(0.5, box.height / 138) : isPhone ? Math.max(2.5, box.width / 156) : Math.max(3, box.height / 176);
    const [width, height] = [Math.ceil(box.width / scale), Math.ceil(box.height / scale)];
    const hasTouchPad = isPhone || window.matchMedia("(pointer: coarse)").matches;
    this.fightView = { width, height, floor: height - (isExpanded ? (hasTouchPad ? 78 : 33) : 38) };
    this.fight.viewWidth = width;
    if (fight.width !== width || fight.height !== height) { fight.width = width; fight.height = height; }
    const zoom = Math.max(3, street.clientWidth / 384, street.clientHeight / 235);
    this.backdrop = { width: Math.ceil(street.clientWidth / zoom), height: Math.ceil(street.clientHeight / zoom) };
    if (street.width !== this.backdrop.width || street.height !== this.backdrop.height) { street.width = this.backdrop.width; street.height = this.backdrop.height; }
    this.draw();
  }

  private draw(isForced = true) {
    if (!this.images || !this.street) return;
    const view = { ...this.fightView, context: this.parts.fight.getContext("2d")!, camera: Math.round(this.fight.camera), time: this.fight.time, isDay: this.isDay, isCalm: false };
    drawFight(view, this.street, this.fight, this.images);
    if (this.mode === "attract") drawSmallBars(view, this.fight);
    else { this.updateHud(); return; }
    const step = Math.floor(this.fight.time * BACKDROP_FPS);
    if (!isForced && step === this.lastBackdrop) return;
    this.lastBackdrop = step;
    this.drawBackdrop(this.street);
    drawCabinet(this.parts.cabinet.getContext("2d")!, this.fight.time, this.fight.fighters[0]);
  }

  private drawBackdrop(street: Street) {
    const { width, height } = this.backdrop;
    const context = this.parts.street.getContext("2d")!;
    context.imageSmoothingEnabled = false;
    const view = { context, width, height, floor: height - 16, camera: STAGE_CENTER, time: this.fight.time * 0.6, isDay: this.isDay, isCalm: true };
    street.drawBack(view);
    street.drawFront(view);
    const [cabinet, area] = [this.parts.cabinet.getBoundingClientRect(), this.parts.street.getBoundingClientRect()];
    const zoom = area.width / width;
    const [x, y, w] = [(cabinet.left + cabinet.width / 2 - area.left) / zoom, (cabinet.bottom - area.top) / zoom, (cabinet.width / zoom)];
    context.fillStyle = "rgba(2,2,20,.5)";
    context.fillRect(Math.floor(x - w * 0.53), Math.floor(y - 5), Math.floor(w * 1.06), 7);
    if (this.isDay) return;
    context.globalCompositeOperation = "lighter";
    glow(context, x, y - w * 0.75, w * 1.15, "255,70,170", 0.32);
    context.save(); context.translate(x, y + 2); context.scale(1, 0.2); glow(context, 0, 0, w * 0.9, "255,80,170", 0.6); context.restore();
    context.globalCompositeOperation = "source-over";
  }

  private updateHud() {
    const { hud } = this.parts;
    this.fight.fighters.forEach((f, i) => {
      const side = hud.querySelector<HTMLElement>(`[data-side="${i}"]`)!;
      side.style.setProperty("--health", String(f.health / f.maxHealth));
      side.style.setProperty("--energy", String(f.energy / 100));
      if (side.dataset.fighter !== f.character.id) {
        side.dataset.fighter = f.character.id;
        side.dataset.body = f.character.body;
        side.querySelector<HTMLElement>("[data-portrait]")!.style.backgroundImage = `url("${FIGHTER_SHEETS[f.character.id].src}")`;
      }
      side.dataset.wins = String(f.wins);
      hud.querySelector(`[data-combo="${i}"]`)!.textContent = f.combo > 1 && this.mode === "play" ? `${f.combo} vuruş` : "";
    });
    hud.querySelector("[data-seconds]")!.textContent = String(Math.ceil(this.fight.secondsLeft)).padStart(2, "0");
  }

  private announce(event: FightEvent) {
    if (this.mode !== "play") return;
    clearTimeout(this.announcementTimer);
    const show = (title: string, detail = "") => {
      const [strong, small] = [document.createElement("strong"), document.createElement("small")];
      strong.textContent = title;
      small.textContent = detail;
      this.parts.announcement.replaceChildren(strong, small);
    };
    if (event.type === "round") show(`Raunt ${event.round}`);
    else if (event.type === "fight") { show("Dövüş!"); this.announcementTimer = setTimeout(() => this.parts.announcement.replaceChildren(), 650); }
    else if (event.winner === null) show("Berabere", "Süre bitti.");
    else show("K.O.!", event.isMatchOver ? `${PLAYER_NAMES[event.winner]} kazandı. En iyi oyunu ikisi aynı takımdayken yapar.` : `Raunt ${PLAYER_NAMES[event.winner]} tarafına yazıldı.`);
  }
}


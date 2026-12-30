import garden from "../application/images/bahce-bahar-gece.png";
import { CABINET, cabinetPaint, drawCabinetTop } from "../arcade/cabinet";
import type { CharacterId } from "../arcade/characters";
import street from "../street/images/sokak-gece.png";
import walkers from "../street/images/yuruyenler.png";
import { WALKERS } from "../street/walker";

const FPS = 15;
/** Ekranın makine içindeki yeri; `login.module.css` aynı birimleri kullanır. */
const SCREEN = { x: 21, y: 45, width: 118 };
const NEIGHBOR_GAP = 156;
const CURTAIN = ["#ff4f9e", "#c21470", "#8d0d52", "#3b22a0", "#2a1a7a", "#160c45"];
const GLITCH_SECONDS = 0.5;
type Settings = { isDay: boolean; isPaused: boolean; walker: CharacterId };
type DrawScreen = (x: number, y: number, width: number, height: number) => void;

/** Aynı sayı hep aynı "rastgele" değeri verir; halının deseni kareden kareye değişmez. */
const noise = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

async function loadImage({ src }: { src: string }) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

/** Atari salonu: ortada formun durduğu makine, geniş ekranda iki yanında oynayan makineler. */
export class LoginScene {
  private context: CanvasRenderingContext2D;
  private images?: { garden: HTMLImageElement; street: HTMLImageElement; walkers: HTMLImageElement };
  private settings: Settings = { isDay: false, isPaused: false, walker: WALKERS[0] };
  private resize = new ResizeObserver(() => this.measure());
  private frame = 0;
  private lastStep = -1;
  private time = 0;
  private screenHeight = 88;
  /** Makinenin sol üst köşesi, çizim biriminde. */
  private origin = { x: 0, y: 0 };
  private pressed = { until: 0, control: 0 };
  private failedAt = -1;
  private pendingSince: number | null = null;

  constructor(private canvas: HTMLCanvasElement, private screen: HTMLElement) {
    this.context = canvas.getContext("2d")!;
  }

  async start() {
    const [gardenImage, streetImage, walkerImage] = await Promise.all([loadImage(garden), loadImage(street), loadImage(walkers)]);
    this.images = { garden: gardenImage, street: streetImage, walkers: walkerImage };
    this.resize.observe(this.canvas.parentElement!);
    this.resize.observe(this.screen);
  }
  dispose() { this.resize.disconnect(); cancelAnimationFrame(this.frame); this.images = undefined; }
  set(settings: Settings) { this.settings = settings; this.redraw(); }

  /** Her tuşta kol oynar ve bir düğme basılır. */
  press() {
    this.pressed = { until: performance.now() / 1000 + 0.14, control: (this.pressed.control + 1) % 3 };
    this.redraw();
  }
  fail() { this.failedAt = performance.now() / 1000; this.redraw(); }
  setPending(isPending: boolean) { this.pendingSince = isPending ? performance.now() / 1000 : null; this.redraw(); }

  private redraw() {
    this.lastStep = -1;
    cancelAnimationFrame(this.frame);
    if (this.images) this.frame = requestAnimationFrame(this.tick);
  }
  private tick = (now: number) => {
    const seconds = now / 1000;
    const step = Math.floor(seconds * FPS);
    if (step !== this.lastStep) {
      this.lastStep = step;
      if (!this.settings.isPaused) this.time = seconds;
      this.draw(seconds);
    }
    if (!this.settings.isPaused) this.frame = requestAnimationFrame(this.tick);
  };

  /** Çizim, sayfadaki ekranın yerine ve boyuna uyar; form uzayınca makine de uzar. */
  private measure() {
    const { canvas, screen } = this;
    const room = canvas.parentElement!.getBoundingClientRect();
    const box = screen.getBoundingClientRect();
    const unit = box.width / SCREEN.width;
    // Telefonda makinenin kenarları pencerenin dışında kalır; çizim orada makinenin kenarından başlar.
    const place = (start: number) => { const units = Math.max(0, Math.ceil(start / unit)); return [units, start - units * unit]; };
    const [x, left] = place(box.left - room.left - SCREEN.x * unit);
    const [y, top] = place(box.top - room.top - SCREEN.y * unit);
    this.origin = { x, y };
    canvas.width = Math.ceil((room.width - left) / unit);
    canvas.height = Math.ceil((room.height - top) / unit);
    Object.assign(canvas.style, { left: `${left}px`, top: `${top}px`, width: `${canvas.width * unit}px`, height: `${canvas.height * unit}px` });
    this.screenHeight = Math.round(box.height / unit);
    this.redraw();
  }

  private walker(id: CharacterId, x: number, y: number, isWalking: boolean, facing: 1 | -1 = 1) {
    const { context: c, time } = this;
    const column = isWalking ? 4 + (Math.floor(time * 9) % 4) : Math.floor(time * 5) % 4;
    c.save(); c.translate(Math.round(x), Math.round(y)); c.scale(facing, 1);
    c.drawImage(this.images!.walkers, column * 64, WALKERS.indexOf(id) * 63, 64, 63, -32, -63, 64, 63);
    c.restore();
  }

  private cabinet(x: number, y: number, now: number, isMain: boolean, drawScreen: DrawScreen) {
    const { context: c, screenHeight } = this;
    const deck = SCREEN.y + screenHeight + 6;
    c.save(); c.translate(x, y);
    const paint = cabinetPaint(c);
    const { box, both } = paint;
    // Beklerken ampuller hızlanır.
    drawCabinetTop(paint, Math.floor(this.time * (isMain && this.pendingSince !== null ? 12 : 5)), deck + 56);
    box(14, 41, 132, screenHeight + 9, "#0c0530"); box(17, 43, 126, screenHeight + 4, "#1c1245"); box(20, 43, 120, 2, "#3a2a7a");
    box(SCREEN.x, SCREEN.y, SCREEN.width, screenHeight, "#0a0530");
    c.save(); c.beginPath(); c.rect(SCREEN.x, SCREEN.y, SCREEN.width, screenHeight); c.clip();
    drawScreen(SCREEN.x, SCREEN.y, SCREEN.width, screenHeight);
    c.restore();

    // Kumanda tablası; ortası sayfadaki gönder düğmesine kalır.
    for (let i = 0; i < 22; i++) box(12 - i * 0.4, deck + i, 136 + i * 0.8, 1, i < 1 ? "#8f7bff" : i % 7 === 0 ? "#5a43d6" : "#4c36c4");
    box(3, deck + 22, 154, 7, "#1d1159"); box(3, deck + 22, 154, 2, "#ff4f9e");
    const control = isMain && now < this.pressed.until ? this.pressed.control : null;
    const tilt = control === null ? 0 : (control - 1) * 2;
    box(20, deck + 12, 18, 5, "#1d1159"); box(28 + tilt / 2, deck + 1, 2, 13, "#c9d2e8"); box(24 + tilt, deck - 6, 10, 9, "#c0182f"); box(25 + tilt, deck - 7, 8, 9, "#ff3b4e"); box(26 + tilt, deck - 6, 2, 2, "#ffc2c8");
    ([["#ffd23e", 118, 5], ["#35e0ee", 131, 4], ["#a05cff", 124, 13]] as const).forEach(([color, left, top], i) => {
      const isDown = i === control;
      box(left - 1, deck + top + 1, 11, 4, "#1d1159"); box(left, deck + top + (isDown ? 1 : -1), 9, 4, color);
      if (!isDown) box(left + 1, deck + top - 1, 5, 1, "#ffffff");
    });

    // Gövde ve yan şeritler
    box(12, deck + 29, 136, 31, "#2a1a7a"); box(12, deck + 29, 136, 2, "#1a0f55");
    for (let i = 0; i < 28; i++) {
      const step = i - (i % 2);
      both(14 + Math.max(0, step - 14), deck + 31 + i, 6, 1, "#ff4f9e");
      if (step >= 8) both(14 + Math.max(0, step - 22), deck + 31 + i, Math.min(5, step - 7), 1, "#35e0ee");
    }
    if (isMain) { box(28, deck + 31, 104, 26, "#05031c"); box(29, deck + 32, 102, 24, "#160c45"); }
    c.restore();
  }

  private draw(now: number) {
    const { context: c, canvas: { width, height }, origin, time, settings: { isDay, isPaused, walker }, images } = this;
    if (!images) return;
    c.imageSmoothingEnabled = false;
    const { box } = cabinetPaint(c);
    // Halı makinenin ayağından pencerenin altına kadar uzanır.
    const floor = origin.y + SCREEN.y + this.screenHeight + 34;

    // Duvar, neon çizgiler ve halı
    box(0, 0, width, height, isDay ? "#b9a4f2" : "#0d0733");
    for (let x = 0; x < width; x += 24) box(x, 0, 12, floor, isDay ? "#c6b4f7" : "#110a40");
    box(0, origin.y + 10, width, 2, "#ff4f9e"); box(0, origin.y + 16, width, 2, "#35e0ee");
    box(0, floor, width, height - floor, isDay ? "#6a4fc9" : "#1b0f52"); box(0, floor, width, 2, isDay ? "#4c36c4" : "#05031c");
    for (let i = 0; i < (width * (height - floor)) / 100; i++) box(noise(i) * width, floor + 4 + noise(i + 9) * (height - floor), 2 + noise(i + 4) * 4, 1, ["#ff4f9e", "#35e0ee", "#ffd23e", "#8f7bff"][i % 4]);

    const neighbor = (x: number, drawScreen: DrawScreen) => {
      this.cabinet(x, origin.y + 6, now, false, drawScreen);
      c.fillStyle = isDay ? "rgba(60,35,150,.35)" : "rgba(8,3,40,.55)";
      c.fillRect(x + 3, origin.y + 6, CABINET.width - 6, SCREEN.y + this.screenHeight + 62);
    };
    if (origin.x > 12) {
      neighbor(origin.x - NEIGHBOR_GAP, (x, y, w, h) => {
        box(x, y, w, h, "#140c3f");
        c.drawImage(images.garden, 100, 60, w, 120, x, y + h - 120, w, 120);
        this.walker("pembe-sac", x + 88, y + h - 20, false, -1);
      });
      neighbor(origin.x + NEIGHBOR_GAP, (x, y, w, h) => {
        const visible = Math.min(images.street.height, h);
        c.drawImage(images.street, 250, images.street.height - visible, w, visible, x, y + h - visible, w, visible);
        this.walker("kulaklik", x + 32, y + h - 16, true);
        this.walker("yesil-sac", x + 84, y + h - 16, false, -1);
      });
    }

    c.fillStyle = "rgba(2,0,20,.5)"; c.fillRect(origin.x + 4, floor + 24, 152, 8);
    this.cabinet(origin.x, origin.y, now, true, (x, y, w, h) => {
      if (this.pendingSince !== null) {
        const waited = now - this.pendingSince;
        const closed = isPaused ? 1 : Math.min(1, waited / 0.35);
        CURTAIN.forEach((color, i) => box(x, y + (h / 6) * i, w, Math.ceil((h / 6) * closed), color));
        this.walker(walker, x + 26 + (isPaused ? 0.5 : (waited / 1.4) % 1) * (w - 52), y + h - 4, true);
      } else if (!isPaused && this.failedAt >= 0 && now - this.failedAt < GLITCH_SECONDS) {
        const step = Math.floor(time * 9);
        for (let i = 0; i < 16; i++) box(x + noise(i + step) * w * 0.6, y + noise(i + 40 + step) * h, w * 0.4, 2, i % 2 ? "#ff3b4e" : "#35e0ee");
      }
    });
  }
}

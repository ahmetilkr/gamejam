import type { SceneImages } from "./images";
import { STAGE_CENTER } from "./fight";

type Layer = CanvasImageSource & { width: number; height: number };
type Rgb = [number, number, number];
export type View = { context: CanvasRenderingContext2D; width: number; height: number; floor: number; camera: number; time: number; isDay: boolean; /** Yazının arkasındaki sakin görünüm: araç, varil ve soldaki bina yok. */ isCalm: boolean };

/** Aynı sayı hep aynı "rastgele" değeri verir; yağmur ve yıldızlar kareden kareye yer değiştirmez. */
const noise = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const wrap = (value: number, size: number) => ((value % size) + size) % size;

export function glow(c: CanvasRenderingContext2D, x: number, y: number, radius: number, rgb: string, alpha: number) {
  const gradient = c.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, `rgba(${rgb},${alpha})`);
  gradient.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = gradient;
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function recolor(image: HTMLImageElement, change: (rgb: Rgb, light: number) => Rgb): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d")!;
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const [r, g, b] = pixels.data.subarray(i, i + 3);
    pixels.data.set(change([r, g, b], (r * 0.3 + g * 0.55 + b * 0.15) / 255), i);
  }
  context.putImageData(pixels, 0, 0);
  return canvas;
}
const between = (from: Rgb, to: Rgb) => (_: Rgb, light: number) => from.map((v, i) => v + (to[i] - v) * Math.min(1, light)) as Rgb;
const brighten = ([r, g, b]: Rgb): Rgb => [260 * (r / 255) ** 0.5, 255 * (g / 255) ** 0.5, 255 * (b / 255) ** 0.54];

const LAMPS = [250, 566];
/** Korkuluk 32 pikselde bir tekrar eder; sakin görünümde soldaki binanın yerine bu parça döşenir. */
const FENCE_START = 304;
const FENCE_LENGTH = 192;

export function createStreet(images: SceneImages) {
  type Scenery = { city: Layer; skyline: Layer; fence: Layer; ground: Layer };
  let day: Scenery | undefined;
  /** Gündüz renkleri ilk gerektiğinde bir kez üretilir. */
  const dayScenery = () => (day ??= {
    city: recolor(images.city, (rgb, light) => between([134, 178, 222], [214, 234, 250])(rgb, light * 2.6)),
    skyline: recolor(images.skyline, (rgb, light) => between([92, 120, 178], [250, 214, 196])(rgb, light * 2.2)),
    fence: recolor(images.fence, brighten), ground: recolor(images.ground, brighten),
  });

  function drawDaySky({ context: c, width, height, camera, time }: View, horizon: number) {
    ["#5db4ec", "#7cc8f2", "#9ed9f7", "#c3e9fb", "#e6f6fd"].forEach((color, i) => {
      const y = Math.floor((horizon * i) / 5);
      c.fillStyle = color;
      c.fillRect(0, y, width, height);
      if (i > 0) for (let x = 0; x < width; x += 2) c.fillRect(x, y - 2 + ((x / 2) % 2), 1, 1);
    });
    const [sunX, sunY] = [Math.floor(width * 0.8 - (camera - STAGE_CENTER) * 0.04), Math.floor(horizon * 0.34)];
    c.fillStyle = "#fff3b8";
    for (let j = -15; j <= 15; j++) { const half = Math.floor(Math.sqrt(225 - j * j)); c.fillRect(sunX - half, sunY + j, half * 2, 1); }
    for (let i = 0; i < 5; i++) {
      const w = 34 + Math.floor(noise(i) * 30);
      const x = Math.floor(wrap(noise(i + 4) * (width + 120) + time * (2 + noise(i) * 3) - camera * 0.08, width + 120) - 70);
      const y = Math.floor(horizon * (0.08 + 0.13 * i));
      c.fillStyle = "#ffffff";
      c.fillRect(x, y, w, 5); c.fillRect(x + 6, y - 4, Math.floor(w * 0.55), 4); c.fillRect(x + 12, y - 7, Math.floor(w * 0.25), 3);
      c.fillStyle = "#d5ecfa";
      c.fillRect(x + 3, y + 5, w - 8, 2);
    }
  }

  function drawNightLights({ context: c, floor, time, isCalm }: View, horizon: number, left: number) {
    c.globalCompositeOperation = "lighter";
    if (!isCalm) {
      const flicker = Math.sin(time * 23) > 0.93 || noise(Math.floor(time * 9)) > 0.94 ? 0.35 : 1;
      glow(c, 130 - left, horizon - 26, 52, "255,80,220", 0.34 * flicker);
      glow(c, 170 - left, horizon - 32, 70, "255,140,40", 0.3);
      glow(c, 58 - left, horizon - 36, 34, "255,140,40", 0.3);
      glow(c, 130 - left, horizon + 16, 60, "255,80,220", 0.2 * flicker);
    }
    glow(c, 664 - left, horizon - 18, 60, "255,120,40", 0.3);
    for (const lamp of isCalm ? LAMPS.slice(1) : LAMPS) {
      const x = lamp - left;
      c.fillStyle = "rgba(255,214,140,.1)";
      c.beginPath(); c.moveTo(x - 3, floor - 122); c.lineTo(x + 4, floor - 122); c.lineTo(x + 44, floor + 6); c.lineTo(x - 44, floor + 6); c.fill();
      glow(c, x, floor - 122, 26, "255,226,160", 0.7);
      c.save(); c.translate(x, floor + 2); c.scale(1, 0.24); glow(c, 0, 0, 54, "255,214,140", 0.4); c.restore();
    }
    c.globalCompositeOperation = "source-over";
  }

  function drawBack(view: View) {
    const { context: c, width, height, floor, camera, time, isDay, isCalm } = view;
    const horizon = floor - 30;
    const left = Math.round(camera - width / 2);
    const scenery: Scenery = isDay ? dayScenery() : images;
    /** Uzaktaki katman yavaş kayar; derinlik böyle oluşur. */
    const tile = (layer: Layer, speed: number, y: number, offset = 0) => {
      for (let x = Math.round(-wrap((camera - STAGE_CENTER) * speed + offset, layer.width)); x < width; x += layer.width) c.drawImage(layer, x, Math.round(y));
    };
    const fly = (car: Layer, speed: number, y: number, offset: number, pause: number) => {
      const x = width + 80 - ((time * speed + offset) % (width + pause));
      c.drawImage(car, Math.round(x), Math.round(y + Math.sin(time * 1.7 + offset) * 3));
    };

    if (isDay) drawDaySky(view, horizon);
    else {
      c.fillStyle = "#00003a";
      c.fillRect(0, 0, width, height);
      tile(images.nightSky, 0.06, horizon - 236, width < 200 ? 40 : -20);
      c.fillStyle = "#cfe9ff";
      for (let i = 0; i < 26; i++) if ((time * 0.7 + noise(i) * 6) % 3 < 0.4) c.fillRect(Math.floor(noise(i + 3) * width), Math.floor(noise(i + 9) * horizon * 0.45), 1, 1);
    }
    tile(scenery.city, 0.16, horizon - 140, 30);
    if (!isDay) {
      c.globalCompositeOperation = "lighter";
      glow(c, width / 2 - (camera - STAGE_CENTER) * 0.06, horizon - 70, width * 0.5, "255,70,90", 0.3);
      c.globalCompositeOperation = "source-over";
    }
    if (!isCalm) fly(images.redCar, 46, horizon - 120, 60, 420);
    tile(scenery.skyline, 0.34, horizon - 88, 150);
    if (!isCalm) fly(images.yellowCar, 74, horizon - 112, 330, 1500);

    if (isCalm) {
      const start = FENCE_START - left;
      c.save(); c.beginPath(); c.rect(start, 0, width, height); c.clip(); c.drawImage(scenery.fence, -left, horizon - 240); c.restore();
      for (let x = start - FENCE_LENGTH; x > -FENCE_LENGTH; x -= FENCE_LENGTH) c.drawImage(scenery.fence, FENCE_START, 0, FENCE_LENGTH, 240, x, horizon - 240, FENCE_LENGTH, 240);
    } else c.drawImage(scenery.fence, -left, horizon - 240);
    for (let x = -wrap(left, 112); x < width; x += 112) c.drawImage(scenery.ground, 48, 0, 112, 144, x, horizon, 112, 144);

    if (!isDay) drawNightLights(view, horizon, left);
    for (const lamp of isCalm ? LAMPS.slice(1) : LAMPS) {
      const x = lamp - left;
      const pole = x + (lamp < STAGE_CENTER ? -22 : 20);
      c.fillStyle = "#0c1420"; c.fillRect(pole, floor - 126, 3, 118); c.fillRect(Math.min(x, pole), floor - 127, 24, 3); c.fillRect(x - 5, floor - 126, 10, 3);
      c.fillStyle = "#2f5560"; c.fillRect(pole, floor - 123, 1, 115);
      c.fillStyle = "#fff2c2"; c.fillRect(x - 4, floor - 123, 8, 1);
    }
    if (!isCalm) c.drawImage(images.barrel, 0, 0, 32, 48, 218 - left, horizon - 32, 32, 48);
    c.drawImage(images.hydrant, 574 - left, horizon - 16);
  }

  /** Dövüşçülerin önünden geçen yağmur ve yapraklar. */
  function drawFront({ context: c, width, height, floor, camera, time, isDay }: View) {
    const horizon = floor - 30;
    const density = width / 300;
    if (!isDay) {
      c.fillStyle = "rgba(160,215,255,.34)";
      for (let i = 0; i < 70 * density; i++) {
        const speed = 1 + noise(i);
        const y = ((noise(i + 20) * height + time * 230 * speed) % (height + 20)) - 10;
        c.fillRect(Math.floor(wrap(noise(i + 40) * (width + 60) - time * 46 * speed - camera * 0.6, width + 60)), Math.floor(y), 1, 5 + Math.floor(noise(i) * 4));
      }
      for (let i = 0; i < 14 * density; i++) {
        const age = time * 2.4 + noise(i);
        const [p, drop] = [age % 1, Math.floor(age)];
        const x = Math.floor(noise(drop * 7 + i) * width);
        const y = Math.floor(horizon + noise(drop * 3 + i + 5) * (height - horizon));
        c.fillStyle = `rgba(190,235,255,${0.6 * (1 - p)})`;
        c.fillRect(x - 1 - p * 2, y, 2, 1); c.fillRect(x + 1 + p * 2, y, 2, 1);
      }
    }
    for (let i = 0; i < 20 * density; i++) {
      const speed = 0.5 + noise(i + 5);
      const y = ((noise(i + 25) * height + time * 26 * speed) % (height + 8)) - 4;
      const x = wrap(noise(i + 45) * (width + 40) + Math.sin(time * speed + i) * 12 - time * 10 * speed - camera * 0.8 * speed, width + 40) - 20;
      c.fillStyle = i % 2 ? "#ffd3e6" : "#ff9fcb";
      c.fillRect(Math.floor(x), Math.floor(y), Math.sin(time * 4 * speed + i) > 0 ? 3 : 2, 2);
    }
  }
  return { drawBack, drawFront };
}
export type Street = ReturnType<typeof createStreet>;

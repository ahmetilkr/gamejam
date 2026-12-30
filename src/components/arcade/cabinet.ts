import type { Fighter } from "./fight";

/** Atari makinesi 160x214 birimdir; ekranın ve tabelanın yeri `arcade.module.css` içinde aynı birimle yazılır. */
export const CABINET = { width: 160, height: 214 };
type Rect = [x: number, y: number, width: number, height: number, color: string];

type Paint = (...rect: Rect) => void;

/** `box` bir dikdörtgen çizer, `both` onu makinenin iki yanına aynalar. */
export function cabinetPaint(c: CanvasRenderingContext2D): { box: Paint; both: Paint } {
  const box: Paint = (x, y, width, height, color) => { c.fillStyle = color; c.fillRect(Math.floor(x), Math.floor(y), Math.floor(width), Math.floor(height)); };
  return { box, both: (x, y, width, height, color) => { box(x, y, width, height, color); box(CABINET.width - x - width, y, width, height, color); } };
}

/** Gövde, tabela ve hoparlör; ana sayfadaki makine ile giriş ekranındaki makine paylaşır. */
export function drawCabinetTop({ box, both }: { box: Paint; both: Paint }, tick: number, bodyHeight: number) {
  box(9, 2, 142, bodyHeight, "#160b45"); box(12, 36, 136, bodyHeight - 34, "#33208f");
  both(9, 2, 3, bodyHeight, "#ff4f9e"); both(9, 2, 1, bodyHeight, "#ff9fcb"); both(12, 36, 2, bodyHeight - 34, "#24156b");

  // Tabela ve yürüyen ampuller
  box(12, 2, 136, 34, "#0c0530"); box(15, 5, 130, 28, "#c21470"); box(15, 5, 130, 9, "#ff4f9e"); box(15, 14, 130, 3, "#e2318a"); box(15, 30, 130, 3, "#8d0d52");
  for (let i = 0; i < 22; i++) { const color = (i + tick) % 3 === 0 ? "#fff6c2" : "#a8741c"; box(16 + i * 6, 3, 2, 1, color); box(16 + i * 6, 34, 2, 1, color); }

  box(14, 37, 132, 5, "#1d1159");
  for (let i = 0; i < 9; i++) both(28 + i * 4, 39, 2, 1, "#0c0530");
}

/** Kol ve düğmeler, ekranda soldaki dövüşçünün hareketini izler. */
export function drawCabinet(c: CanvasRenderingContext2D, time: number, fighter: Fighter) {
  const paint = cabinetPaint(c);
  const { box, both } = paint;
  const tick = Math.floor(time * 5);
  c.clearRect(0, 0, CABINET.width, CABINET.height);
  drawCabinetTop(paint, tick, 204);

  // Ekran çerçevesi
  box(14, 41, 132, 97, "#0c0530"); box(17, 43, 126, 92, "#1c1245"); box(20, 43, 120, 2, "#3a2a7a"); box(19, 44, 2, 90, "#120a33"); box(139, 44, 2, 90, "#2c1f63");
  box(21, 44, 118, 89, "#000000"); box(20, 133, 120, 2, "#3a2a7a");

  // Kumanda tablası
  for (let i = 0; i < 14; i++) box(12 - i * 0.6, 138 + i, 136 + i * 1.2, 1, i < 1 ? "#8f7bff" : i % 7 === 0 ? "#5a43d6" : "#4c36c4");
  box(3, 152, 154, 8, "#1d1159"); box(3, 152, 154, 2, "#ff4f9e"); both(3, 160, 154, 2, "#0c0530");
  const tilt = Math.sign(Math.round(fighter.speedX / 40)) * 2;
  box(33, 146, 14, 4, "#1d1159"); box(39 + tilt / 2, 137, 2, 11, "#c9d2e8"); box(36 + tilt, 131, 8, 8, "#c0182f"); box(37 + tilt, 130, 6, 8, "#ff3b4e"); box(38 + tilt, 131, 2, 2, "#ffc2c8");
  const pressed = { light: 0, heavy: 1, air: 1, special: 3 }[fighter.state as string];
  ([["#ffd23e", 86, 142], ["#35e0ee", 99, 140], ["#4be36f", 112, 142], ["#ff4f9e", 88, 147], ["#ffffff", 101, 146], ["#ff8a2a", 114, 147]] as const).forEach(([color, x, y], i) => {
    const isDown = i === pressed;
    box(x - 1, y + 1, 10, 3, "#1d1159"); box(x, y + (isDown ? 1 : 0), 8, 3, color);
    if (!isDown) box(x + 1, y, 4, 1, "#ffffff");
  });

  // Gövde, yan şeritler ve para kapağı
  box(12, 162, 136, 44, "#2a1a7a"); box(12, 162, 136, 3, "#1a0f55");
  for (let i = 0; i < 44; i++) {
    const step = i - (i % 2);
    both(14 + Math.max(0, step - 14), 162 + i, Math.min(6, 46 - step), 1, "#ff4f9e");
    if (step >= 8) both(14 + Math.max(0, step - 22), 162 + i, Math.min(5, step - 7), 1, "#35e0ee");
  }
  box(55, 166, 50, 38, "#0c0530"); box(57, 168, 46, 34, "#3b3f5c"); box(57, 168, 46, 1, "#8a90b5");
  for (const x of [63, 84]) { box(x, 172, 13, 15, "#15172b"); box(x + 1, 173, 11, 9, tick % 8 < 5 ? "#ff3b4e" : "#a31527"); box(x + 6, 174, 1, 6, "#ffffff"); box(x + 3, 184, 7, 1, "#c9d2e8"); }
  box(70, 192, 20, 6, "#15172b"); box(71, 193, 18, 1, "#5d638a");
  both(14, 206, 20, 5, "#0c0530"); both(12, 210, 24, 3, "#06021f");
}

import type { HomeLayout, ThemeColors } from "@/db/schema/events";

/** Yazı tipleri projeyle birlikte gelir; başka sunucudan indirilmez. */
export const THEME_FONTS = {
  system: { label: "Sistem yazı tipi", css: "\"Segoe UI Variable Text\", \"Segoe UI\", system-ui, sans-serif" },
  grotesk: { label: "Space Grotesk (teknik)", css: "\"Space Grotesk Variable\", sans-serif" },
  /** Fraunces dosyasında "ş" bozuk çizildiği için Literata kullanılır; kayıtlı temalarda geçen anahtar değişmedi. */
  fraunces: { label: "Literata (klasik)", css: "\"Literata Variable\", serif" },
  nunito: { label: "Nunito (yuvarlak)", css: "\"Nunito Variable\", sans-serif" },
  mono: { label: "JetBrains Mono (retro)", css: "\"JetBrains Mono Variable\", monospace" },
} as const;
export type ThemeFont = keyof typeof THEME_FONTS;

export const HERO_STYLES = { poster: "Afiş (kapak tam genişlik)", split: "Yan yana (metin ve kapak)", plain: "Sade (kapaksız)" } as const;
export type HeroStyle = keyof typeof HERO_STYLES;

export const HOME_SECTIONS = {
  about: "Hakkında", calendar: "Takvim", instructors: "Eğitmenler", organizers: "Organizatörler",
  sponsors: "Sponsorlar", rules: "Kurallar", faqs: "Sık sorulan sorular", contact: "Konum ve iletişim",
} as const;
export type HomeSection = keyof typeof HOME_SECTIONS;

/** Rengi seçilmemiş etkinlik de site gibi koyu açılır. */
export const DEFAULT_COLORS: ThemeColors = { background: "#0b0830", surface: "#17114a", text: "#f4f0ff", accent: "#c0aaff" };
/** Rengi seçilmeden arşivlenmiş eski etkinliklerin o günkü görünümü. Yeni arşivler renkleri kendi kaydında taşır; bu değerler değişmez. */
export const PAST_DEFAULT_COLORS: ThemeColors = { background: "#f3f5f1", surface: "#ffffff", text: "#17211c", accent: "#14634a" };
/** Belge beyaz kâğıda basılır; açık renk vurgu orada okunmaz. */
export const DEFAULT_CERTIFICATE_ACCENT = "#14634a";

const isKeyOf = <T extends object>(object: T, key: unknown): key is keyof T => typeof key === "string" && Object.hasOwn(object, key);

/** Eksik veya eski kayıtları varsayılanla tamamlar; sonradan eklenen bölüm sona gelir. */
export function resolveLayout(layout: Partial<HomeLayout>) {
  const saved = (layout.sections ?? []).filter((s): s is { key: HomeSection; visible: boolean } => isKeyOf(HOME_SECTIONS, s.key));
  const missing = (Object.keys(HOME_SECTIONS) as HomeSection[]).filter((key) => !saved.some((s) => s.key === key));
  return {
    hero: isKeyOf(HERO_STYLES, layout.hero) ? layout.hero : "poster" as HeroStyle,
    sections: [...saved, ...missing.map((key) => ({ key, visible: true }))],
  };
}
export const resolveFont = (font: string | null | undefined) => THEME_FONTS[isKeyOf(THEME_FONTS, font) ? font : "system"].css;

const channel = (hex: string, at: number) => {
  const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
/** WCAG kontrast oranı (1-21). */
export function contrast(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}
/** Vurgu rengini beyaz kâğıtta okunana kadar koyulaştırır; tonu ve doygunluğu korunur. Zaten okunan renk değişmez. */
export function readableOnPaper(hex: string) {
  const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255);
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
  const lightness = (max + min) / 2;
  const reach = Math.min(lightness, 1 - lightness);
  let color = hex;
  for (let l = lightness; l > 0 && contrast(color, "#ffffff") < 4.5; l -= 0.01) {
    // Her kanalın açıklıktan uzaklığı, yeni açıklığın izin verdiği aralığa oranlanır (HSL).
    const scale = reach > 0 ? Math.min(l, 1 - l) / reach : 0;
    color = `#${[r, g, b].map((c) => Math.round(Math.min(1, Math.max(0, l + (c - lightness) * scale)) * 255).toString(16).padStart(2, "0")).join("")}`;
  }
  return color;
}
/** Metin için 7 aranır; ikincil metin bu rengin soluk hali olduğu için o da 4,5'in üstünde kalır. */
export function contrastProblems(colors: ThemeColors) {
  const checks = [
    ["Metin rengi arka planda", colors.text, colors.background, 7], ["Metin rengi kutularda", colors.text, colors.surface, 7],
    ["Vurgu rengi arka planda", colors.accent, colors.background, 4.5], ["Vurgu rengi kutularda", colors.accent, colors.surface, 4.5],
  ] as const;
  return checks.filter(([, a, b, minimum]) => contrast(a, b) < minimum)
    .map(([label, a, b, minimum]) => `${label} yeterince okunmuyor (kontrast ${contrast(a, b).toFixed(1)}, en az ${minimum} olmalı).`);
}
export const readableOn = (hex: string) => (contrast(hex, "#ffffff") >= contrast(hex, "#101010") ? "#ffffff" : "#101010");

import { expect, it } from "vitest";
import { contrast, DEFAULT_CERTIFICATE_ACCENT, DEFAULT_COLORS, readableOnPaper } from "@/modules/events/theme-options";

it("belgedeki isim her vurgu renginde beyaz kâğıtta okunur", () => {
  for (const accent of [DEFAULT_COLORS.accent, "#ff9ec4", "#8fc7ff", "#f0a6ca", "#ffff00", "#ffffff", "#00ff00"]) expect(contrast(readableOnPaper(accent), "#ffffff")).toBeGreaterThanOrEqual(4.5);
});
it("zaten okunan renge dokunmaz", () => {
  for (const accent of [DEFAULT_CERTIFICATE_ACCENT, "#9a3412", "#000000"]) expect(readableOnPaper(accent)).toBe(accent);
});

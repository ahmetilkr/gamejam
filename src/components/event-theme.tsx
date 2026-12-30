import type { CSSProperties, ReactNode } from "react";
import type { eventThemes } from "@/db/schema";
import { DEFAULT_COLORS, readableOn, resolveFont } from "@/modules/events/theme-options";

type Theme = Pick<typeof eventThemes.$inferSelect, "colors" | "fontFamily" | "backgroundFileId"> | undefined;

/** Etkinliğin kendi görünümü. Yalnızca bu kapsayıcının içini etkiler; diğer etkinlikler ve yönetim ekranları değişmez. */
export function EventTheme({ theme, children }: { theme: Theme; children: ReactNode }) {
  const c = { ...DEFAULT_COLORS, ...theme?.colors };
  const mix = (amount: number) => `color-mix(in srgb, ${c.text} ${amount}%, ${c.background})`;
  const style = {
    "--page": c.background, "--surface": c.surface, "--ink": c.text, "--accent": c.accent, "--on-accent": readableOn(c.accent),
    "--muted": mix(80), "--line": mix(60), "--rule": mix(20),
    fontFamily: resolveFont(theme?.fontFamily),
    ...(theme?.backgroundFileId && { backgroundImage: `url(/api/dosyalar/${theme.backgroundFileId}?g=1280)`, backgroundSize: "480px" }),
  } as CSSProperties;
  return <div className="flex-1 bg-page text-ink" data-gorunum={readableOn(c.background) === "#ffffff" ? "dark" : "light"} style={style}>{children}</div>;
}

"use client";

import type { ColorSchemeChoice } from "@/lib/color-scheme";
import { setMotionPaused, useMotionPaused } from "@/lib/motion";
import { saveColorScheme, useColorScheme } from "@/lib/use-color-scheme";

/** Üst çubuktaki iki düğme. Yazı, basınca ne olacağını söyler. */
export function ViewControls({ current }: { current: ColorSchemeChoice }) {
  const isDark = useColorScheme(current) === "dark";
  return (
    <div className="flex gap-2">
      <button type="button" className="button button-quiet" aria-label={isDark ? "Açık görünüm" : "Koyu görünüm"} onClick={() => saveColorScheme(isDark ? "light" : "dark")}>{isDark ? "Açık" : "Koyu"}</button>
      <MotionButton />
    </div>
  );
}

/** Rengi etkinlikten gelen sayfada tek başına durur. */
export function MotionButton() {
  const isPaused = useMotionPaused();
  return <button type="button" className="button button-quiet" aria-label={isPaused ? "Başlat, animasyonlar" : "Durdur, animasyonlar"} onClick={() => setMotionPaused(!isPaused)}>{isPaused ? "Başlat" : "Durdur"}</button>;
}

"use client";

import { useId } from "react";
import type { ColorSchemeChoice } from "@/lib/color-scheme";
import { saveColorScheme, useColorSchemeChoice } from "@/lib/use-color-scheme";

export function ColorSchemePicker({ current }: { current: ColorSchemeChoice }) {
  const id = useId();
  const choice = useColorSchemeChoice(current);
  return (
    <div className="flex items-center gap-3">
      <label htmlFor={id}>Görünüm</label>
      <select id={id} className="control w-auto" value={choice} onChange={(e) => saveColorScheme(e.target.value as ColorSchemeChoice)}>
        <option value="dark">Koyu</option><option value="light">Açık</option><option value="device">Cihazın ayarı</option>
      </select>
    </div>
  );
}

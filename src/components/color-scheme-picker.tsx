"use client";

import { useId } from "react";
import { COLOR_SCHEME_COOKIE, type ColorScheme } from "@/lib/color-scheme";

/** Tercih yalnızca bu tarayıcıda, kişisel bilgi içermeyen bir çerezde durur. */
export function ColorSchemePicker({ current }: { current?: ColorScheme }) {
  const id = useId();
  return (
    <div className="flex items-center gap-3">
      <label htmlFor={id}>Görünüm</label>
      <select id={id} className="control w-auto" defaultValue={current ?? ""} onChange={(e) => {
        const { value } = e.target;
        document.cookie = `${COLOR_SCHEME_COOKIE}=${value}; path=/; max-age=${value ? 31536000 : 0}; samesite=lax`;
        document.documentElement.style.colorScheme = value;
      }}>
        <option value="">Cihazın ayarı</option><option value="light">Açık</option><option value="dark">Koyu</option>
      </select>
    </div>
  );
}

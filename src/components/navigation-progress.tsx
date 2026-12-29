"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/** Bağlantı başarısız olursa çubuk sonsuza kadar kalmasın. */
const LONGEST_WAIT = 20_000;

/**
 * Bağlantıya basılınca sayfa gelene kadar üstte ince bir çubuk gösterir. `loading.tsx` kullanılmaz: yanıtı 200 ile
 * başlatır ve yetkisiz sayfa 404 dönemez. Çubuk 150 ms gecikmeli görünür; hızlı açılan sayfada yanıp sönmez.
 */
export function NavigationProgress() {
  const path = usePathname();
  const query = useSearchParams().toString();
  const here = `${path}?${query}`;
  /** Tıklandığı andaki adres; adres değişince çubuk kendiliğinden kalkar. */
  const [leaving, setLeaving] = useState<string | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      // Next.js kendi yürüttüğü geçişte olayı durdurur; indirme ve dış bağlantılar buraya girmez.
      if (!link || !event.defaultPrevented) return;
      const target = new URL(link.href);
      if (target.origin !== location.origin || (target.pathname === location.pathname && target.search === location.search)) return;
      setLeaving(here);
      clearTimeout(timer);
      timer = setTimeout(() => setLeaving(null), LONGEST_WAIT);
    };
    window.addEventListener("click", onClick);
    return () => { window.removeEventListener("click", onClick); clearTimeout(timer); };
  }, [here]);

  return leaving === here && <div aria-hidden="true" data-testid="gecis-cubugu" className="navigation-progress" />;
}

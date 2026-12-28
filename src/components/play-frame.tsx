"use client";

import { useRef, useState } from "react";

/**
 * Oyun ayrı kökende ve `allow-same-origin` verilmeden çalışır: çerezlere, oturuma ve bu sayfaya erişemez.
 * Oynanmak istenene kadar yüklenmez.
 */
export function PlayFrame({ url, title }: { url: string; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  if (!isPlaying) {
    return (
      <button type="button" onClick={() => setIsPlaying(true)} className="grid aspect-video w-full place-items-center rounded-lg border border-rule bg-surface text-xl font-semibold text-accent hover:underline">
        Tarayıcıda oyna
      </button>
    );
  }
  return (
    <div className="grid gap-2">
      <iframe ref={frame} src={url} title={title} sandbox="allow-scripts allow-pointer-lock" allow="autoplay; fullscreen; gamepad" referrerPolicy="no-referrer"
        className="aspect-video w-full rounded-lg border border-rule bg-black" onLoad={() => frame.current?.focus()} />
      <button type="button" className="button button-quiet justify-self-start" onClick={() => void frame.current?.requestFullscreen()}>Tam ekran</button>
    </div>
  );
}

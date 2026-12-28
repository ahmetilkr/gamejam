"use client";

import { useEffect, useState } from "react";

const split = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [["gün", Math.floor(s / 86400)], ["saat", Math.floor(s / 3600) % 24], ["dakika", Math.floor(s / 60) % 60], ["saniye", s % 60]] as const;
};

/** Sunucu saatine göre sayar; cihazın saati yanlış olsa da kalan süre doğrudur. */
export function Countdown({ target, serverNow, label }: { target: string; serverNow: string; label: string }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const timer = setInterval(() => setElapsed(performance.now() - start), 1000);
    return () => clearInterval(timer);
  }, []);
  const parts = split(Date.parse(target) - Date.parse(serverNow) - elapsed);
  return (
    <div role="timer" aria-live="off">
      <p className="mb-2 font-medium">{label}</p>
      <p className="flex flex-wrap gap-x-6 gap-y-2">
        {parts.map(([unit, value]) => (
          <span key={unit} className="grid">
            <span className="text-4xl font-bold tabular-nums">{String(value).padStart(2, "0")}</span>
            <span className="text-sm">{unit}</span>
          </span>
        ))}
      </p>
    </div>
  );
}

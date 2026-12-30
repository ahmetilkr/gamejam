import { useSyncExternalStore } from "react";

/** Kişinin "Durdur" seçimi; seçmediyse cihazın "hareketi azalt" ayarı geçerlidir. */
let choice: boolean | null = null;
const listeners = new Set<() => void>();
const prefersReduced = () => window.matchMedia("(prefers-reduced-motion: reduce)");

function subscribe(listener: () => void) {
  const query = prefersReduced();
  listeners.add(listener);
  query.addEventListener("change", listener);
  return () => { listeners.delete(listener); query.removeEventListener("change", listener); };
}
export function setMotionPaused(isPaused: boolean) {
  choice = isPaused;
  for (const listener of listeners) listener();
}
export const useMotionPaused = () => useSyncExternalStore(subscribe, () => choice ?? prefersReduced().matches, () => false);

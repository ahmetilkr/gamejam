import { useSyncExternalStore } from "react";
import type { CharacterId } from "../arcade/characters";
import { WALKER_COOKIE } from "./walker";

let choice: CharacterId | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export const useWalker = (initial: CharacterId) => useSyncExternalStore(subscribe, () => choice ?? initial, () => initial);

/** Seçim yalnızca bu tarayıcıda, kişisel bilgi içermeyen bir çerezde durur. */
export function saveWalker(id: CharacterId) {
  document.cookie = `${WALKER_COOKIE}=${id}; path=/; max-age=31536000; samesite=lax`;
  choice = id;
  for (const listener of listeners) listener();
}

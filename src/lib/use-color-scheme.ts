import { useSyncExternalStore } from "react";
import { COLOR_SCHEME_COOKIE, readColorScheme, type ColorScheme, type ColorSchemeChoice } from "./color-scheme";

const prefersDark = () => window.matchMedia("(prefers-color-scheme: dark)");

function subscribe(listener: () => void) {
  const query = prefersDark();
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributeFilter: ["data-gorunum"] });
  query.addEventListener("change", listener);
  return () => { observer.disconnect(); query.removeEventListener("change", listener); };
}
const readChoice = () => readColorScheme(document.documentElement.dataset.gorunum);
const readScheme = (): ColorScheme => { const choice = readChoice(); return choice === "device" ? (prefersDark().matches ? "dark" : "light") : choice; };

export const useColorSchemeChoice = (initial: ColorSchemeChoice) => useSyncExternalStore(subscribe, readChoice, () => initial);
/** O an ekranda görünen; sunucu cihazın ayarını bilemez, bu yüzden ilk çizimde `undefined` olabilir. */
export const useColorScheme = (initial: ColorSchemeChoice) => useSyncExternalStore(subscribe, readScheme, () => (initial === "device" ? undefined : initial));

/** Tercih yalnızca bu tarayıcıda, kişisel bilgi içermeyen bir çerezde durur. */
export function saveColorScheme(value: ColorSchemeChoice) {
  document.cookie = `${COLOR_SCHEME_COOKIE}=${value}; path=/; max-age=31536000; samesite=lax`;
  document.documentElement.dataset.gorunum = value;
}

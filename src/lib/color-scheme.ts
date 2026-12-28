export const COLOR_SCHEME_COOKIE = "gorunum";
export type ColorScheme = "light" | "dark";
/** Bilinmeyen değer cihazın ayarına bırakılır. */
export const readColorScheme = (value?: string): ColorScheme | undefined => (value === "light" || value === "dark" ? value : undefined);

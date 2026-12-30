export const COLOR_SCHEME_COOKIE = "gorunum";
export type ColorScheme = "light" | "dark";
/** `device`: cihazın ayarı izlenir. */
export type ColorSchemeChoice = ColorScheme | "device";
/** Seçim yapmamış kişiye site koyu açılır. */
export const readColorScheme = (value?: string): ColorSchemeChoice => (value === "light" || value === "device" ? value : "dark");

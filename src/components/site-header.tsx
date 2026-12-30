import { cookies } from "next/headers";
import { COLOR_SCHEME_COOKIE, readColorScheme } from "@/lib/color-scheme";
import { ViewControls } from "./home/view-controls";
import { PublicHeader } from "./public-header";

/** Görünüm ve animasyon düğmeleri olan üst çubuk. */
export async function SiteHeader() {
  return <PublicHeader><ViewControls current={readColorScheme((await cookies()).get(COLOR_SCHEME_COOKIE)?.value)} /></PublicHeader>;
}

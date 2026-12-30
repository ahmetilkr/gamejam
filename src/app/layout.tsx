import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import "@fontsource-variable/literata/wght.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "@fontsource-variable/nunito/wght.css";
import "@fontsource-variable/space-grotesk/wght.css";
import "@fontsource-variable/sora/wght.css";
import "@fontsource/jersey-10/latin.css";
import "@fontsource/jersey-10/latin-ext.css";
import "./globals.css";
import { NavigationProgress } from "@/components/navigation-progress";
import { Toaster } from "@/components/toaster";
import { COLOR_SCHEME_COOKIE, readColorScheme } from "@/lib/color-scheme";

export const metadata: Metadata = {
  title: { default: "Game Jam Yönetim Platformu", template: "%s | Game Jam Yönetim" },
  description: "Oyun geliştirme kampı ve game jam yönetim platformu",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Çerez okunduğu için bütün sayfalar istek anında çizilir; betiklere o isteğe özel değer ancak böyle yazılabilir (src/proxy.ts).
  const colorScheme = readColorScheme((await cookies()).get(COLOR_SCHEME_COOKIE)?.value);
  return (
    <html lang="tr" className="h-full antialiased" data-gorunum={colorScheme}>
      <body className="flex min-h-full flex-col">{children}<Toaster /><Suspense><NavigationProgress /></Suspense></body>
    </html>
  );
}

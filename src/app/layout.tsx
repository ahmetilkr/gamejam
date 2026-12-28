import type { Metadata } from "next";
import "@fontsource-variable/fraunces/wght.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "@fontsource-variable/nunito/wght.css";
import "@fontsource-variable/space-grotesk/wght.css";
import "./globals.css";
import { Toaster } from "@/components/toaster";

export const metadata: Metadata = {
  title: { default: "Game Jam Yönetim Platformu", template: "%s | Game Jam Yönetim" },
  description: "Oyun geliştirme kampı ve game jam yönetim platformu",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}<Toaster /></body>
    </html>
  );
}

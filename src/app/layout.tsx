import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Game Jam Yönetim Platformu", template: "%s | Game Jam Yönetim" },
  description: "Oyun geliştirme kampı ve game jam yönetim platformu",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
import { getActor } from "@/server/request";

/** `children` bağlantıların sağına gelir; ana sayfa görünüm düğmelerini burada gösterir. */
export async function PublicHeader({ children }: { children?: ReactNode }) {
  const actor = await getActor();
  return (
    <div className="border-b border-rule bg-surface">
      <div className={`mx-auto flex w-full flex-wrap items-center justify-between gap-x-6 px-5 py-2 ${children ? "max-w-[1240px]" : "max-w-5xl"}`}>
        <Link href="/" prefetch={false} className="inline-flex min-h-11 items-center font-pixel text-3xl leading-none text-accent">Game Jam</Link>
        <nav aria-label="Site" className={`flex flex-wrap gap-x-5 ${children ? "max-sm:order-last max-sm:w-full sm:ml-auto" : ""}`}>
          <Link href="/arsiv" prefetch={false} className="inline-flex min-h-11 items-center hover:underline">Arşiv</Link>
          <Link href="/galeri" prefetch={false} className="inline-flex min-h-11 items-center hover:underline">Galeri</Link>
          <Link href="/belge" prefetch={false} className="inline-flex min-h-11 items-center hover:underline">Belge doğrula</Link>
          <Link href={actor ? "/panel" : "/giris"} prefetch={false} className="inline-flex min-h-11 items-center hover:underline">{actor ? "Panelim" : "Giriş yap"}</Link>
        </nav>
        {children}
      </div>
    </div>
  );
}

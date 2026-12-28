import Link from "next/link";
import { getActor } from "@/server/request";

export async function PublicHeader() {
  const actor = await getActor();
  return (
    <div className="border-b border-rule bg-surface">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-6 px-5 py-2">
        <Link href="/" prefetch={false} className="inline-flex min-h-11 items-center font-semibold text-accent">Game Jam</Link>
        <nav aria-label="Site" className="flex flex-wrap gap-x-5">
          <Link href="/arsiv" prefetch={false} className="inline-flex min-h-11 items-center hover:underline">Arşiv</Link>
          <Link href="/galeri" prefetch={false} className="inline-flex min-h-11 items-center hover:underline">Galeri</Link>
          <Link href="/belge" prefetch={false} className="inline-flex min-h-11 items-center hover:underline">Belge doğrula</Link>
          <Link href={actor ? "/panel" : "/giris"} prefetch={false} className="inline-flex min-h-11 items-center hover:underline">{actor ? "Panelim" : "Giriş yap"}</Link>
        </nav>
      </div>
    </div>
  );
}

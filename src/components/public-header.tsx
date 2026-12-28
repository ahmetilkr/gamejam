import Link from "next/link";
import { getActor } from "@/server/request";

export async function PublicHeader() {
  const actor = await getActor();
  return (
    <div className="border-b border-rule bg-surface">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-6 px-5 py-2">
        <Link href="/" className="inline-flex min-h-11 items-center font-semibold text-accent">Game Jam</Link>
        <Link href={actor ? "/panel" : "/giris"} className="inline-flex min-h-11 items-center hover:underline">{actor ? "Panelim" : "Giriş yap"}</Link>
      </div>
    </div>
  );
}

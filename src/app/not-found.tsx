import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Sayfa bulunamadı" };

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start justify-center gap-4 px-6 py-10">
      <h1 className="text-3xl font-bold">Sayfa bulunamadı</h1>
      <p>Böyle bir sayfa yok veya görme yetkin yok.</p>
      <Link href="/panel" className="button button-primary">Etkinliklerime git</Link>
    </main>
  );
}

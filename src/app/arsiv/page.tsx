import type { Metadata } from "next";
import Link from "next/link";
import { Field, SelectField } from "@/components/form";
import { Pagination } from "@/components/pagination";
import { PublicHeader } from "@/components/public-header";
import { StoredImage } from "@/components/stored-image";
import { getDb } from "@/db/client";
import { readParams } from "@/lib/search-params";
import { listArchive } from "@/modules/archive/archive";

export const metadata: Metadata = { title: "Arşiv" };

export default async function ArchiveListPage({ searchParams }: PageProps<"/arsiv">) {
  const read = readParams(await searchParams);
  const [query, year] = [read.text("ara").trim(), read.number("yil")];
  const { rows, total, page, pageCount, years } = await listArchive(getDb(), { query, year: year && year >= 2000 && year <= 2200 ? year : undefined, page: read.page() });
  return (
    <>
      <PublicHeader />
      <main className="mx-auto w-full max-w-5xl px-5 py-14">
        <h1 className="mb-8 text-4xl font-bold tracking-tight">Geçmiş etkinlikler</h1>
        <form className="mb-8 flex flex-wrap items-end gap-4">
          <Field label="Etkinlik, tema, oyun veya takım" name="ara" type="search" defaultValue={query} maxLength={100} />
          <SelectField label="Yıl" name="yil" placeholder="Hepsi" defaultValue={year?.toString()} options={years.map((y) => ({ value: String(y), label: String(y) }))} />
          <button className="button button-quiet">Ara</button>
        </form>
        <p role="status" className="mb-4 text-muted">{total} etkinlik</p>
        <ul className="grid gap-6 sm:grid-cols-2">
          {rows.map(({ id, slug, summary: a, theme }) => {
            const winner = a.results?.ranking.find((r) => r.rank === 1);
            return (
              <li key={id} className="panel relative overflow-hidden" style={{ borderTop: `6px solid ${theme.colors.accent ?? "var(--accent)"}` }}>
                {theme.coverFileId && <StoredImage fileId={theme.coverFileId} alt="" sizes="(min-width: 640px) 50vw, 100vw" className="mb-4 h-40 w-full rounded object-cover" />}
                <h2 className="text-xl font-bold"><Link href={`/etkinlik/${slug}`} className="after:absolute after:inset-0 hover:underline">{a.name}</Link></h2>
                <p className="text-muted">{[a.year, a.topic && `Tema: ${a.topic}`, `${a.stats.participants} katılımcı`, `${a.stats.games} oyun`].filter(Boolean).join(", ")}</p>
                {winner && <p>Kazanan: {winner.name}, {winner.team}</p>}
              </li>
            );
          })}
        </ul>
        <Pagination path="/arsiv" query={{ ara: query, yil: year?.toString() }} page={page} pageCount={pageCount} />
      </main>
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EventTheme } from "@/components/event-theme";
import { PublicHeader } from "@/components/public-header";
import { getDb } from "@/db/client";
import { formatDateTime, formatScore } from "@/lib/labels";
import { getResults } from "@/modules/jury/results";
import { loadPage } from "../load-page";

export const metadata: Metadata = { title: "Sonuçlar" };

export default async function ResultsPage({ params }: PageProps<"/etkinlik/[slug]/sonuclar">) {
  const page = await loadPage((await params).slug);
  if (!page) notFound();
  const results = await getResults(getDb(), null, page.event.id);
  const name = (g: { name: string; slug: string; status: string }) => (g.status === "published" ? <Link href={`/oyun/${g.slug}`} className="link">{g.name}</Link> : g.name);
  return (
    <EventTheme theme={page.theme}>
      <PublicHeader />
      <main className="mx-auto max-w-3xl px-5 py-10">
        <p><Link href={`/etkinlik/${page.event.slug}`} className="link">{page.event.name}</Link></p>
        <h1 className="mb-8 text-4xl font-bold tracking-tight">Sonuçlar</h1>
        {!results ? <p className="panel">Sonuçlar henüz açıklanmadı.</p> : (
          <div className="grid gap-12">
            <section>
              <h2 className="mb-1 text-2xl font-bold text-accent">Jüri sıralaması</h2>
              <p className="mb-4 text-muted">{formatDateTime(results.announcedAt!)} tarihinde açıklandı.</p>
              <ol className="rows">
                {results.ranking.map((r) => (
                  <li key={r.gameId} className={`flex items-baseline justify-between gap-4 ${r.rank <= 3 ? "text-2xl font-semibold" : ""}`}>
                    <span>{r.rank}. {name(r)} <span className="text-base font-normal text-muted">{r.team}</span></span><span className="tabular-nums">{formatScore(r.finalScore)}</span>
                  </li>
                ))}
              </ol>
            </section>
            {results.awards.length > 0 && (
              <section><h2 className="mb-3 text-2xl font-bold text-accent">Ödüller</h2>
                <dl className="grid gap-3">{results.awards.map((a, i) => <div key={i}><dt className="text-muted">{a.category}{a.rank > 1 && `, ${a.rank}.`}</dt><dd className="text-xl">{name(a)}, {a.team}</dd></div>)}</dl>
              </section>
            )}
            {results.votes.length > 0 && (
              <section><h2 className="mb-1 text-2xl font-bold text-accent">Halkın seçimi</h2>
                <p className="mb-3 text-xl">{results.favourites.map((g, i) => <span key={g.gameId}>{i > 0 && ", "}{name(g)}</span>)}</p>
                <ol className="grid gap-1">{results.votes.map((v) => <li key={v.gameId} className="flex justify-between gap-4"><span>{v.name}</span><span className="tabular-nums">{v.count} oy</span></li>)}</ol>
              </section>
            )}
          </div>
        )}
      </main>
    </EventTheme>
  );
}

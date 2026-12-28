import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EventTheme } from "@/components/event-theme";
import { PublicHeader } from "@/components/public-header";
import { StoredImage } from "@/components/stored-image";
import { getDb } from "@/db/client";
import { listPublishedGames } from "@/modules/games/games";
import { loadPage } from "../load-page";

export const metadata: Metadata = { title: "Oyunlar" };

export default async function GamesPage({ params }: PageProps<"/etkinlik/[slug]/oyunlar">) {
  const page = await loadPage((await params).slug);
  if (!page) notFound();
  const games = await listPublishedGames(getDb(), page.event.id);
  return (
    <EventTheme theme={page.theme}>
      <PublicHeader />
      <main className="mx-auto max-w-5xl px-5 py-10">
        <p><Link href={`/etkinlik/${page.event.slug}`} className="link">{page.event.name}</Link></p>
        <h1 className="mb-8 text-4xl font-bold tracking-tight">Oyunlar</h1>
        {games.length === 0 ? <p className="panel">Yayınlanan oyun henüz yok.</p> : (
          <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {games.map((g) => (
              <li key={g.id}>
                <Link href={`/oyun/${g.slug}`} className="group grid gap-2">
                  {g.coverFileId ? <StoredImage fileId={g.coverFileId} alt="" sizes="(min-width: 1024px) 320px, (min-width: 640px) 50vw, 100vw" className="aspect-video w-full rounded-lg object-cover" />
                    : <span aria-hidden className="grid aspect-video place-items-center rounded-lg border border-rule bg-surface p-4 text-center text-2xl font-bold text-accent">{g.name}</span>}
                  <span className="text-xl font-semibold group-hover:underline">{g.name}</span>
                  <span className="text-muted">{[g.team, g.genre, g.isPlayable && "tarayıcıda oynanır"].filter(Boolean).join(", ")}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </EventTheme>
  );
}

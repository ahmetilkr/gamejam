import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { EventTheme } from "@/components/event-theme";
import { ActionForm, SubmitButton } from "@/components/form";
import { PlayFrame } from "@/components/play-frame";
import { PublicHeader } from "@/components/public-header";
import { StoredImage } from "@/components/stored-image";
import { getDb } from "@/db/client";
import { getEnv } from "@/env";
import { formatBytes, formatDateTime } from "@/lib/labels";
import { getEventTheme } from "@/modules/events/public-page";
import { getGamePage } from "@/modules/games/games";
import { createPlayUrl } from "@/modules/games/html5";
import { getVotingState } from "@/modules/voting/votes";
import { getActor } from "@/server/request";
import { voteAction } from "../actions";
import { getVoter } from "../voter";

const loadGame = cache(async (slug: string) => getGamePage(getDb(), await getActor(), slug));

export async function generateMetadata({ params }: PageProps<"/oyun/[slug]">): Promise<Metadata> {
  const entry = await loadGame((await params).slug);
  return entry ? { title: entry.game.name, description: entry.game.description?.slice(0, 160), robots: entry.game.status === "published" ? undefined : { index: false } } : {};
}

export default async function GamePage({ params }: PageProps<"/oyun/[slug]">) {
  const entry = await loadGame((await params).slug);
  if (!entry) notFound();
  const { game, team, event, media, credits, final } = entry;
  const voter = await getVoter();
  const [theme, voting] = await Promise.all([getEventTheme(getDb(), event.id), getVotingState(getDb(), event.id, voter)]);
  const env = getEnv();
  const facts = [["Tür", game.genre], ["Motor", game.engine], ["Teknolojiler", game.technologies.join(", ")], ["Teslim", final && formatDateTime(final.version.submittedAt)]].filter((f): f is [string, string] => Boolean(f[1]));
  const canVote = game.status === "published" && voting?.isOpen;
  return (
    <EventTheme theme={theme}>
      <PublicHeader />
      {game.status !== "published" && <p role="status" className="bg-accent px-5 py-3 text-center font-medium" style={{ color: "var(--on-accent)" }}>Bu oyun henüz yayında değil, yalnızca yetkililer görüyor.</p>}
      <main className="mx-auto grid max-w-5xl gap-12 px-5 py-10">
        <div>
          <p><Link href={`/etkinlik/${event.slug}/oyunlar`} className="link">{event.name} oyunları</Link></p>
          <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-6xl">{game.name}</h1>
          <p className="mt-2 text-lg">{team.name}</p>
        </div>
        {final?.version.isHtml5 ? <PlayFrame url={createPlayUrl(env.GAMES_URL, env.GAMES_SECRET, final.version.id)} title={game.name} />
          : game.coverFileId && <StoredImage fileId={game.coverFileId} alt={`${game.name} kapağı`} className="max-h-[32rem] w-full rounded-lg object-cover" priority />}
        <div className="grid gap-10 md:grid-cols-[2fr_1fr]">
          <div className="grid content-start gap-8">
            <p className="max-w-prose whitespace-pre-line text-lg">{game.description}</p>
            {game.howToPlay && <section><h2 className="mb-2 text-2xl font-bold text-accent">Nasıl oynanır</h2><p className="max-w-prose whitespace-pre-line">{game.howToPlay}</p></section>}
            {media.length > 0 && (
              <section><h2 className="mb-3 text-2xl font-bold text-accent">Ekran görüntüleri</h2>
                <ul className="grid gap-4 sm:grid-cols-2">{media.map((m) => <li key={m.id}><StoredImage fileId={m.fileId} alt={m.caption ?? `${game.name} ekran görüntüsü`} sizes="(min-width: 640px) 320px, 100vw" className="w-full rounded-md" />{m.caption && <p className="mt-1 text-sm text-muted">{m.caption}</p>}</li>)}</ul>
              </section>
            )}
          </div>
          <aside className="grid content-start gap-6">
            {final && (final.version.fileId
              ? <a href={`/api/dosyalar/${final.version.fileId}`} className="button button-primary">İndir ({formatBytes(final.sizeBytes ?? 0)})</a>
              : <a href={final.version.url!} className="button button-primary" rel="noopener noreferrer nofollow" target="_blank">İndirme sayfasına git</a>)}
            {canVote && (voting.votedGameId ? <p className="notice">{voting.votedGameId === game.id ? "Oyunu bu oyuna verdin." : "Oyunu başka bir oyuna verdin."}</p>
              : voting.requiresLogin && !voter.userId ? <p>Oy vermek için <Link href="/giris" className="link">giriş yap</Link> veya <Link href="/kayit" className="link">hesap aç</Link>.</p>
              : <ActionForm action={voteAction} className="grid gap-2"><input type="hidden" name="gameId" value={game.id} /><SubmitButton pendingText="Kaydediliyor…">Bu oyuna oy ver</SubmitButton><p className="text-sm text-muted">Etkinlik başına tek oy hakkın var, sonra değiştirilemez.</p></ActionForm>)}
            <dl className="grid gap-3">{facts.map(([label, value]) => <div key={label}><dt className="text-sm text-muted">{label}</dt><dd>{value}</dd></div>)}</dl>
            {credits.length > 0 && <div><h2 className="font-semibold">Yapanlar</h2><ul>{credits.map((c) => <li key={c.participantId}>{c.fullName}: {c.contribution}</li>)}</ul></div>}
            {[["Video", game.videoUrl], ["Kaynak kodu", game.repositoryUrl]].map(([label, url]) => url && <a key={label} href={url} className="link" rel="noopener noreferrer nofollow" target="_blank">{label}</a>)}
          </aside>
        </div>
      </main>
    </EventTheme>
  );
}

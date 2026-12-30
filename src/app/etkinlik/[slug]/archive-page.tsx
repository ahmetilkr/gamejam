import Link from "next/link";
import styles from "@/components/event-home/event-home.module.css";
import { EventTilePage, PhaseBars, Tile, TileSections, type TileSection } from "@/components/event-home/event-tiles";
import { MediaItems } from "@/components/media-card";
import { StoredImage } from "@/components/stored-image";
import { getDb } from "@/db/client";
import type { eventArchives } from "@/db/schema";
import { formatDate, formatMinutes, formatScore } from "@/lib/labels";
import { PAST_DEFAULT_COLORS } from "@/modules/events/theme-options";
import { listPosts } from "@/modules/media/media";

/** Arşivlenen etkinliğin kalıcı sayfası. Metinler ve tema arşivlendiği andaki kayıttan gelir; yalnızca fotoğraflar canlıdır, sonradan kaldırılabilir. */
export async function ArchivePage({ archive, slug }: { archive: typeof eventArchives.$inferSelect; slug: string }) {
  const { summary: a, themeSnapshot: theme } = archive;
  const media = await listPosts(getDb(), null, { eventId: archive.eventId, page: 1, perPage: 6 });
  const dates = a.phases.length > 0 && `${formatDate(new Date(a.phases[0].startsAt))} – ${formatDate(new Date(Math.max(...a.phases.map((p) => +new Date(p.endsAt)))))}`;
  const number = (n: number) => n.toLocaleString("tr-TR");
  const stats = ([["başvuru", number(a.stats.applications)], ["katılımcı", number(a.stats.participants)], ["saat eğitim", number(a.stats.trainingHours)], ["takım", number(a.stats.teams)], ["oyun", number(a.stats.games)], ...(a.stats.attendanceRate === null ? [] : [["ortalama devam", `%${number(a.stats.attendanceRate)}`] as [string, string]])] as [string, string][]).filter(([, value]) => value !== "0");
  const slugs = new Map(a.games.map((g) => [g.name, g.slug]));
  const game = (name: string) => (slugs.has(name) ? <Link className="link" href={`/oyun/${slugs.get(name)}`}>{name}</Link> : name);
  const jam = a.phases.find((p) => p.type === "jam");
  const winner = a.results?.ranking.filter((r) => r.rank === 1) ?? [];
  const sections: TileSection[] = [
    ...(a.description ? [{ key: "hakkinda", title: "Etkinlik", size: 5, content: <p className={styles.lead}>{a.description}</p> }] : []),
    ...(a.games.length > 0 ? [{ key: "oyunlar", title: "Oyunlar", size: 12, content: (
      <>
        <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {a.games.map((g) => (
            <li key={g.id}><Link href={`/oyun/${g.slug}`} className="group grid gap-2">
              {g.coverFileId ? <StoredImage fileId={g.coverFileId} alt="" sizes="(min-width: 1024px) 320px, 50vw" className="aspect-video w-full rounded-lg object-cover" /> : <span aria-hidden className="grid aspect-video place-items-center rounded-lg border border-rule bg-surface p-4 text-center text-2xl font-bold text-accent">{g.name}</span>}
              <span className="text-xl font-semibold group-hover:underline">{g.name}</span><span className="text-muted">{[g.team, g.genre].filter(Boolean).join(", ")}</span>
            </Link></li>
          ))}
        </ul>
      </>
    ) }] : []),
    ...(a.results ? [{ key: "sonuclar", title: "Sonuçlar ve ödüller", size: 7, content: (
      <>
        <ol className="rows max-w-3xl">{a.results.ranking.map((r) => <li key={r.name} className="flex items-baseline justify-between gap-4"><span>{r.rank}. <strong>{game(r.name)}</strong> <span className="text-muted">{r.team}</span></span><span className="tabular-nums">{formatScore(r.score)}</span></li>)}</ol>
        {(a.results.awards.length > 0 || a.results.favourites.length > 0) && (
          <dl className="mt-8 grid gap-4 sm:grid-cols-2">
            {a.results.awards.map((w, i) => <div key={i}><dt className="text-muted">{w.category}{w.rank > 1 && `, ${w.rank}.`}</dt><dd className="text-xl">{game(w.name)}, {w.team}</dd></div>)}
            {a.results.favourites.length > 0 && <div><dt className="text-muted">Halkın seçimi</dt><dd className="text-xl">{a.results.favourites.join(", ")}</dd></div>}
          </dl>
        )}
      </>
    ) }] : []),
    ...(a.trainings.length > 0 ? [{ key: "egitimler", title: "Eğitim programı", size: 5, tone: "cool" as const, content: <ul className="rows max-w-3xl">{a.trainings.map((t) => <li key={t.title}><h3 className="font-semibold">{t.title}</h3><p>{t.instructors.join(", ")}</p>{t.sessions.length > 0 && <p className="text-muted">{t.sessions.map((s) => formatDate(new Date(s.startsAt))).join(", ")}. Toplam {formatMinutes(t.sessions.reduce((sum, s) => sum + s.minutes, 0))}</p>}</li>)}</ul> }] : []),
    ...(a.teams.length > 0 ? [{ key: "takimlar", title: "Takımlar", size: 12, content: <ul className="grid gap-x-8 gap-y-5 sm:grid-cols-2 md:grid-cols-3">{a.teams.map((t) => <li key={t.name}><h3 className="font-semibold">{t.name}</h3><p>{t.members.join(", ")}</p></li>)}</ul> }] : []),
    ...(media.posts.length > 0 ? [{ key: "fotograflar", title: "Fotoğraflar ve videolar", size: 12, content: (
      <>
        <ul className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">{media.posts.map((p) => <li key={p.id}><MediaItems items={p.items.slice(0, 1)} fallback={p.caption ?? "Etkinlikten bir kare"} className="aspect-video w-full rounded-lg object-cover" /></li>)}</ul>
        <p className="mt-5"><Link className="link" href={`/etkinlik/${slug}/medya`}>Hepsini gör ({media.total})</Link></p>
      </>
    ) }] : []),
    ...(a.phases.length > 0 ? [{ key: "takvim", title: "Takvim", size: 7, content: <PhaseBars phases={a.phases.map((p) => ({ type: p.type, startsAt: new Date(p.startsAt), endsAt: new Date(p.endsAt) }))} now={null} /> }] : []),
    ...(a.sponsors.length > 0 ? [{ key: "sponsorlar", title: "Sponsorlar", size: 5, tone: "cream" as const, content: <ul className="grid gap-5 sm:grid-cols-2 md:grid-cols-3">{a.sponsors.map((s) => <li key={s.name}>{s.logoFileId && <StoredImage fileId={s.logoFileId} alt="" sizes="240px" className="mb-3 h-20 w-full object-contain object-left" />}{s.url ? <a href={s.url} rel="noopener noreferrer nofollow" className="link font-semibold">{s.name}</a> : <span className="font-semibold">{s.name}</span>}{s.category && <span className="block text-muted">{s.category}</span>}</li>)}</ul> }] : []),
    { key: "ekip", title: "Ekip", size: 12, tone: "light" as const, content: <dl className="grid gap-5 sm:grid-cols-3">{([["Organizatörler", a.organizers], ["Eğitmenler", a.instructors], ["Jüri", a.jury]] as const).filter(([, list]) => list.length).map(([label, list]) => <div key={label}><dt className="font-semibold">{label}</dt><dd>{list.join(", ")}</dd></div>)}</dl> },
  ];
  return (
    <EventTilePage name={a.name} jamStart={jam && new Date(jam.startsAt)} theme={{ ...theme, colors: { ...PAST_DEFAULT_COLORS, ...theme.colors } }} hero="poster"
      intro={<p className={styles.plate}><span>{[a.year, a.location, dates].filter(Boolean).join(", ")}</span><Link className="link" href="/arsiv">Arşive dön</Link></p>}
      side={<>
        {(winner.length > 0 || a.topic) && (
          <Tile title={winner.length > 0 ? "Kazanan" : "Tema"} tone="accent">
            {winner.map((w) => <p key={w.name} className="text-2xl"><strong>{game(w.name)}</strong><span className="block text-lg">{w.team}</span></p>)}
            {a.topic && <p className={winner.length > 0 ? "mt-4" : "text-2xl"}>{winner.length > 0 && "Tema: "}<strong>{a.topic}</strong></p>}
          </Tile>
        )}
        {stats.length > 0 && <Tile title="Sayılarla" tone="deep"><dl className={styles.stats}>{stats.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></Tile>}
      </>}>
      <TileSections sections={sections} />
    </EventTilePage>
  );
}

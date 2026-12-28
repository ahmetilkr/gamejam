import Link from "next/link";
import { EventTheme } from "@/components/event-theme";
import { MediaItems } from "@/components/media-card";
import { PublicHeader } from "@/components/public-header";
import { StoredImage } from "@/components/stored-image";
import { getDb } from "@/db/client";
import type { eventArchives } from "@/db/schema";
import { formatDate, formatMinutes, formatScore, PHASE_LABELS } from "@/lib/labels";
import { listPosts } from "@/modules/media/media";

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return <section aria-labelledby={id}><h2 id={id} className="mb-5 text-3xl font-bold text-accent">{title}</h2>{children}</section>;
}

/** Arşivlenen etkinliğin kalıcı sayfası. Metinler ve tema arşivlendiği andaki kayıttan gelir; yalnızca fotoğraflar canlıdır, sonradan kaldırılabilir. */
export async function ArchivePage({ archive, slug }: { archive: typeof eventArchives.$inferSelect; slug: string }) {
  const { summary: a, themeSnapshot: theme } = archive;
  const media = await listPosts(getDb(), null, { eventId: archive.eventId, page: 1, perPage: 6 });
  const dates = a.phases.length > 0 && `${formatDate(new Date(a.phases[0].startsAt))} – ${formatDate(new Date(Math.max(...a.phases.map((p) => +new Date(p.endsAt)))))}`;
  const number = (n: number) => n.toLocaleString("tr-TR");
  const stats = ([["başvuru", number(a.stats.applications)], ["katılımcı", number(a.stats.participants)], ["saat eğitim", number(a.stats.trainingHours)], ["takım", number(a.stats.teams)], ["oyun", number(a.stats.games)], ...(a.stats.attendanceRate === null ? [] : [["ortalama devam", `%${number(a.stats.attendanceRate)}`] as [string, string]])] as [string, string][]).filter(([, value]) => value !== "0");
  const slugs = new Map(a.games.map((g) => [g.name, g.slug]));
  const game = (name: string) => (slugs.has(name) ? <Link className="link" href={`/oyun/${slugs.get(name)}`}>{name}</Link> : name);
  const winner = a.results?.ranking.filter((r) => r.rank === 1) ?? [];
  return (
    <EventTheme theme={theme}>
      <PublicHeader />
      <main>
        {theme.coverFileId && <StoredImage fileId={theme.coverFileId} alt="" className="h-[38vh] min-h-56 w-full object-cover" priority />}
        <header className="mx-auto grid max-w-5xl gap-5 px-5 py-14">
          <p><Link className="link" href="/arsiv">Arşiv</Link></p>
          {theme.logoFileId && <StoredImage fileId={theme.logoFileId} alt={`${a.name} logosu`} sizes="160px" className="h-20 w-fit object-contain" priority />}
          <h1 className="text-5xl font-bold tracking-tight text-balance sm:text-7xl">{a.name}</h1>
          <p className="text-lg">{[a.year, a.location, dates].filter(Boolean).join(", ")}</p>
          {winner.length > 0 && <p className="text-2xl">Kazanan: {winner.map((w, i) => <strong key={w.name}>{i > 0 && ", "}{game(w.name)} <span className="font-normal">({w.team})</span></strong>)}</p>}
          {a.topic && <p className="text-lg">Tema: <strong>{a.topic}</strong></p>}
        </header>
        <div className="mx-auto grid max-w-5xl gap-16 px-5 pb-20">
          <dl className="flex flex-wrap gap-x-10 gap-y-5" aria-label="İstatistikler">{stats.map(([label, value]) => <div key={label} className="flex flex-col-reverse"><dt className="text-muted">{label}</dt><dd className="text-4xl font-bold tabular-nums">{value}</dd></div>)}</dl>
          {a.description && <Section id="hakkinda" title="Etkinlik"><p className="max-w-prose whitespace-pre-line text-lg">{a.description}</p></Section>}
          {a.games.length > 0 && (
            <Section id="oyunlar" title="Oyunlar">
              <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
                {a.games.map((g) => (
                  <li key={g.id}><Link href={`/oyun/${g.slug}`} className="group grid gap-2">
                    {g.coverFileId ? <StoredImage fileId={g.coverFileId} alt="" sizes="(min-width: 1024px) 320px, 50vw" className="aspect-video w-full rounded-lg object-cover" /> : <span aria-hidden className="grid aspect-video place-items-center rounded-lg border border-rule bg-surface p-4 text-center text-2xl font-bold text-accent">{g.name}</span>}
                    <span className="text-xl font-semibold group-hover:underline">{g.name}</span><span className="text-muted">{[g.team, g.genre].filter(Boolean).join(", ")}</span>
                  </Link></li>
                ))}
              </ul>
            </Section>
          )}
          {a.results && (
            <Section id="sonuclar" title="Sonuçlar ve ödüller">
              <ol className="rows max-w-3xl">{a.results.ranking.map((r) => <li key={r.name} className="flex items-baseline justify-between gap-4"><span>{r.rank}. <strong>{game(r.name)}</strong> <span className="text-muted">{r.team}</span></span><span className="tabular-nums">{formatScore(r.score)}</span></li>)}</ol>
              {(a.results.awards.length > 0 || a.results.favourites.length > 0) && (
                <dl className="mt-8 grid gap-4 sm:grid-cols-2">
                  {a.results.awards.map((w, i) => <div key={i}><dt className="text-muted">{w.category}{w.rank > 1 && `, ${w.rank}.`}</dt><dd className="text-xl">{game(w.name)}, {w.team}</dd></div>)}
                  {a.results.favourites.length > 0 && <div><dt className="text-muted">Halkın seçimi</dt><dd className="text-xl">{a.results.favourites.join(", ")}</dd></div>}
                </dl>
              )}
            </Section>
          )}
          {a.teams.length > 0 && <Section id="takimlar" title="Takımlar"><ul className="grid gap-x-8 gap-y-5 sm:grid-cols-2 md:grid-cols-3">{a.teams.map((t) => <li key={t.name}><h3 className="font-semibold">{t.name}</h3><p>{t.members.join(", ")}</p></li>)}</ul></Section>}
          {a.trainings.length > 0 && (
            <Section id="egitimler" title="Eğitim programı">
              <ul className="rows max-w-3xl">{a.trainings.map((t) => <li key={t.title}><h3 className="font-semibold">{t.title}</h3><p>{t.instructors.join(", ")}</p>{t.sessions.length > 0 && <p className="text-muted">{t.sessions.map((s) => formatDate(new Date(s.startsAt))).join(", ")}. Toplam {formatMinutes(t.sessions.reduce((sum, s) => sum + s.minutes, 0))}</p>}</li>)}</ul>
            </Section>
          )}
          {media.posts.length > 0 && (
            <Section id="fotograflar" title="Fotoğraflar ve videolar">
              <ul className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">{media.posts.map((p) => <li key={p.id}><MediaItems items={p.items.slice(0, 1)} fallback={p.caption ?? "Etkinlikten bir kare"} className="aspect-video w-full rounded-lg object-cover" /></li>)}</ul>
              <p className="mt-5"><Link className="link" href={`/etkinlik/${slug}/medya`}>Hepsini gör ({media.total})</Link></p>
            </Section>
          )}
          {a.phases.length > 0 && <Section id="takvim" title="Takvim"><dl className="grid max-w-2xl gap-3">{a.phases.map((p) => <div key={p.type} className="grid sm:grid-cols-[12rem_1fr]"><dt className="font-semibold">{PHASE_LABELS[p.type]}</dt><dd>{formatDate(new Date(p.startsAt))} – {formatDate(new Date(p.endsAt))}</dd></div>)}</dl></Section>}
          <Section id="ekip" title="Ekip">
            <dl className="grid gap-5 sm:grid-cols-3">{([["Organizatörler", a.organizers], ["Eğitmenler", a.instructors], ["Jüri", a.jury]] as const).filter(([, list]) => list.length).map(([label, list]) => <div key={label}><dt className="font-semibold">{label}</dt><dd>{list.join(", ")}</dd></div>)}</dl>
          </Section>
          {a.sponsors.length > 0 && <Section id="sponsorlar" title="Sponsorlar"><ul className="grid gap-5 sm:grid-cols-2 md:grid-cols-3">{a.sponsors.map((s) => <li key={s.name}>{s.logoFileId && <StoredImage fileId={s.logoFileId} alt="" sizes="240px" className="mb-3 h-20 w-full object-contain object-left" />}{s.url ? <a href={s.url} rel="noopener noreferrer nofollow" className="link font-semibold">{s.name}</a> : <span className="font-semibold">{s.name}</span>}{s.category && <span className="block text-muted">{s.category}</span>}</li>)}</ul></Section>}
        </div>
      </main>
    </EventTheme>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Countdown } from "@/components/countdown";
import { EventTheme } from "@/components/event-theme";
import { PublicHeader } from "@/components/public-header";
import { StoredImage } from "@/components/stored-image";
import { formatDateTime, PHASE_LABELS } from "@/lib/labels";
import { getDb } from "@/db/client";
import { getArchive } from "@/modules/archive/archive";
import { isPhaseOpen, nextMilestone, type EventPage } from "@/modules/events/public-page";
import { HOME_SECTIONS, resolveLayout, type HomeSection } from "@/modules/events/theme-options";
import { ArchivePage } from "./archive-page";
import { loadPage } from "./load-page";

export async function generateMetadata({ params }: PageProps<"/etkinlik/[slug]">): Promise<Metadata> {
  const page = await loadPage((await params).slug);
  if (!page) return {};
  const isListed = page.event.status !== "draft" && page.event.visibility === "public";
  return { title: page.event.name, description: page.event.description?.slice(0, 160), robots: isListed ? undefined : { index: false } };
}

/** Boş bölüm sayfada hiç görünmez. */
function sectionContent(page: EventPage): Record<HomeSection, React.ReactNode> {
  const { event, phases, faqs, sponsors } = page;
  const names = (list: string[]) => list.length > 0 && <ul className="flex flex-wrap gap-x-8 gap-y-2 text-lg">{list.map((n) => <li key={n}>{n}</li>)}</ul>;
  return {
    about: event.description && <p className="max-w-prose whitespace-pre-line text-lg">{event.description}</p>,
    calendar: phases.length > 0 && (
      <>
        <dl className="rows grid">
          {phases.map((p) => (
            <div key={p.id} className="grid gap-1 border-t border-rule py-4 sm:grid-cols-[12rem_1fr]">
              <dt className="font-semibold">{PHASE_LABELS[p.type]}</dt>
              <dd>{formatDateTime(p.startsAt)} – {formatDateTime(p.endsAt)}</dd>
            </div>
          ))}
        </dl>
        <a href={`/etkinlik/${event.slug}/takvim.ics`} className="link mt-3 inline-flex min-h-11 items-center">Takvimime ekle</a>
      </>
    ),
    instructors: names(page.instructors),
    organizers: names(page.organizers),
    sponsors: sponsors.length > 0 && (
      <ul className="grid gap-5 sm:grid-cols-2 md:grid-cols-3">
        {sponsors.map((s) => {
          const content = <>
            {s.logoFileId && <StoredImage fileId={s.logoFileId} alt="" sizes="240px" className="mb-3 h-20 w-full object-contain" />}
            <span className="font-semibold">{s.name}</span>{s.category && <span className="block text-muted">{s.category}</span>}
          </>;
          return <li key={s.id} className="panel">{s.url ? <a href={s.url} rel="noopener noreferrer nofollow" className="block hover:underline">{content}</a> : content}</li>;
        })}
      </ul>
    ),
    rules: event.rules && <ul className="grid max-w-prose list-disc gap-2 pl-5">{event.rules.split("\n").filter((r) => r.trim()).map((r, i) => <li key={i}>{r}</li>)}</ul>,
    faqs: faqs.length > 0 && (
      <div className="rows grid max-w-prose">
        {faqs.map((f) => (
          <details key={f.id} className="border-t border-rule py-2">
            <summary className="min-h-11 cursor-pointer py-2 font-semibold">{f.question}</summary>
            <p className="whitespace-pre-line pb-3">{f.answer}</p>
          </details>
        ))}
      </div>
    ),
    contact: (event.location || event.contactEmail || event.contactPhone) && (
      <address className="grid gap-1 not-italic">
        {event.location && <p>{event.location}</p>}
        {event.contactEmail && <a className="link" href={`mailto:${event.contactEmail}`}>{event.contactEmail}</a>}
        {event.contactPhone && <a className="link" href={`tel:${event.contactPhone.replace(/[^+\d]/g, "")}`}>{event.contactPhone}</a>}
      </address>
    ),
  };
}

export default async function PublicEventPage({ params }: PageProps<"/etkinlik/[slug]">) {
  const page = await loadPage((await params).slug);
  if (!page) notFound();
  if (page.event.status === "archived") {
    const archive = await getArchive(getDb(), page.event.id);
    if (archive) return <ArchivePage archive={archive} slug={page.event.slug} />;
  }
  const { event, theme, phases } = page;
  const layout = resolveLayout(theme?.homeLayout ?? {});
  const now = new Date();
  const milestone = event.status === "published" ? nextMilestone(phases, now) : null;
  const content = sectionContent(page);
  const cover = theme?.coverFileId && layout.hero !== "plain" ? theme.coverFileId : null;

  const intro = (
    <div className="grid content-center gap-6">
      {theme?.logoFileId && <StoredImage fileId={theme.logoFileId} alt={`${event.name} logosu`} sizes="160px" className="h-20 w-fit object-contain" priority />}
      <h1 className="text-5xl font-bold tracking-tight text-balance sm:text-7xl">{event.name}</h1>
      {milestone && (
        <Countdown target={milestone.at.toISOString()} serverNow={now.toISOString()}
          label={milestone.kind === "ends" ? `${PHASE_LABELS[milestone.type]} bitimine kalan` : `${PHASE_LABELS[milestone.type]} başlangıcına kalan`} />
      )}
      {(page.hasGames || page.hasResults || page.hasMedia) && (
        <div className="flex flex-wrap items-center gap-4">
          {page.hasGames && <Link href={`/etkinlik/${event.slug}/oyunlar`} className="button button-primary px-8 text-lg">Oyunları gör</Link>}
          {page.hasResults && <Link href={`/etkinlik/${event.slug}/sonuclar`} className="button button-quiet px-8 text-lg">Sonuçlar</Link>}
          {page.hasMedia && <Link href={`/etkinlik/${event.slug}/medya`} className="button button-quiet px-8 text-lg">Fotoğraflar</Link>}
        </div>
      )}
      {event.status === "published" && isPhaseOpen(phases, "application", now) && (
        <div className="flex flex-wrap items-center gap-4">
          <Link href={`/etkinlik/${event.slug}/basvur`} className="button button-primary px-8 text-lg">Başvur</Link>
          <Link href="/basvurum" className="link inline-flex min-h-11 items-center">Başvurumu takip et</Link>
        </div>
      )}
    </div>
  );
  return (
    <EventTheme theme={theme}>
      <PublicHeader />
      {event.status === "draft" && (
        <p role="status" className="bg-accent px-5 py-3 text-center font-medium" style={{ color: "var(--on-accent)" }}>
          Ön izleme. Bu sayfa henüz yayında değil, yalnızca yönetenler görüyor.
        </p>
      )}
      <main>
        {cover && layout.hero === "poster" && (
          <StoredImage fileId={cover} alt="" className="h-[38vh] min-h-56 w-full object-cover" priority />
        )}
        <div className={`mx-auto grid max-w-5xl gap-10 px-5 py-14 ${cover && layout.hero === "split" ? "md:grid-cols-2" : ""}`}>
          {intro}
          {cover && layout.hero === "split" && <StoredImage fileId={cover} alt="" sizes="(min-width: 768px) 50vw, 100vw" className="w-full rounded-lg object-cover" priority />}
        </div>
        <div className="mx-auto grid max-w-5xl gap-16 px-5 pb-20">
          {layout.sections.filter((s) => s.visible && content[s.key]).map((s) => (
            <section key={s.key} aria-labelledby={`bolum-${s.key}`}>
              <h2 id={`bolum-${s.key}`} className="mb-5 text-3xl font-bold text-accent">{HOME_SECTIONS[s.key]}</h2>
              {content[s.key]}
            </section>
          ))}
        </div>
        {page.canManage && (
          <p className="mx-auto max-w-5xl px-5 pb-10"><Link href={`/etkinlikler/${event.id}/genel`} className="link">Etkinliği yönet</Link></p>
        )}
      </main>
    </EventTheme>
  );
}

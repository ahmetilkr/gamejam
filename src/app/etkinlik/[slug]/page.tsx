import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Countdown } from "@/components/countdown";
import styles from "@/components/event-home/event-home.module.css";
import { EventTilePage, People, PhaseBars, Tile, TileSections, type Tone } from "@/components/event-home/event-tiles";
import { StoredImage } from "@/components/stored-image";
import { PHASE_LABELS } from "@/lib/labels";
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

const TILES: Record<HomeSection, { size: number; tone?: Tone }> = {
  about: { size: 5 }, calendar: { size: 7 }, instructors: { size: 4, tone: "cool" }, organizers: { size: 4 }, sponsors: { size: 4, tone: "light" }, rules: { size: 4 }, faqs: { size: 8 }, contact: { size: 4, tone: "cream" },
};

/** Boş bölüm sayfada hiç görünmez. */
function sectionContent(page: EventPage, now: Date): Record<HomeSection, React.ReactNode> {
  const { event, phases, faqs, sponsors } = page;
  return {
    about: event.description && <p className={styles.lead}>{event.description}</p>,
    calendar: phases.length > 0 && (
      <>
        <PhaseBars phases={phases} now={now} />
        <a href={`/etkinlik/${event.slug}/takvim.ics`} className="button button-quiet mt-5">Takvimime ekle</a>
      </>
    ),
    instructors: page.instructors.length > 0 && <People names={page.instructors} />,
    organizers: page.organizers.length > 0 && <People names={page.organizers} />,
    sponsors: sponsors.length > 0 && (
      <ul className="grid gap-3">
        {sponsors.map((s) => {
          const content = <>
            {s.logoFileId && <StoredImage fileId={s.logoFileId} alt="" sizes="240px" className="mb-3 h-20 w-full object-contain" />}
            <span className="font-semibold">{s.name}</span>{s.category && <span className="block text-muted">{s.category}</span>}
          </>;
          return <li key={s.id} className="panel">{s.url ? <a href={s.url} rel="noopener noreferrer nofollow" className="block hover:underline">{content}</a> : content}</li>;
        })}
      </ul>
    ),
    rules: event.rules && <ul className={styles.rules}>{event.rules.split("\n").filter((r) => r.trim()).map((r, i) => <li key={i}>{r}</li>)}</ul>,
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
  const content = sectionContent(page, now);
  const canApply = event.status === "published" && isPhaseOpen(phases, "application", now);
  const hasLinks = canApply || page.hasGames || page.hasResults || page.hasMedia;
  return (
    <EventTilePage name={event.name} jamStart={phases.find((p) => p.type === "jam")?.startsAt} theme={theme} hero={layout.hero}
      notice={event.status === "draft" && (
        <p role="status" className="bg-accent px-5 py-3 text-center font-medium" style={{ color: "var(--on-accent)" }}>
          Ön izleme. Bu sayfa henüz yayında değil, yalnızca yönetenler görüyor.
        </p>
      )}
      side={(milestone || hasLinks) && <>
        {milestone && (
          <div className={`${styles.tile} ${styles.countdown}`} data-tone="accent">
            <Countdown target={milestone.at.toISOString()} serverNow={now.toISOString()}
              label={milestone.kind === "ends" ? `${PHASE_LABELS[milestone.type]} bitimine kalan` : `${PHASE_LABELS[milestone.type]} başlangıcına kalan`} />
          </div>
        )}
        {hasLinks && (
          <Tile title={canApply ? "Sen de katıl" : "Etkinliği gez"} tone="deep" className={styles.actions}>
            {canApply && <Link href={`/etkinlik/${event.slug}/basvur`} className="button button-primary">Başvur</Link>}
            {canApply && <Link href="/basvurum" className="button button-quiet">Başvurumu takip et</Link>}
            {page.hasGames && <Link href={`/etkinlik/${event.slug}/oyunlar`} className={`button ${canApply ? "button-quiet" : "button-primary"}`}>Oyunları gör</Link>}
            {page.hasResults && <Link href={`/etkinlik/${event.slug}/sonuclar`} className="button button-quiet">Sonuçlar</Link>}
            {page.hasMedia && <Link href={`/etkinlik/${event.slug}/medya`} className="button button-quiet">Fotoğraflar</Link>}
          </Tile>
        )}
      </>}>
      <TileSections sections={layout.sections.filter((s) => s.visible && content[s.key]).map((s) => ({ key: s.key, title: HOME_SECTIONS[s.key], content: content[s.key], ...TILES[s.key] }))} />
      {page.canManage && <p className={styles.manage}><Link href={`/etkinlikler/${event.id}/genel`} className="link">Etkinliği yönet</Link></p>}
    </EventTilePage>
  );
}

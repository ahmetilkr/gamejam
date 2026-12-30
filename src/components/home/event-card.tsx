import Link from "next/link";
import { StoredImage } from "@/components/stored-image";
import { CATEGORY_LABELS, formatDayMonth, formatDayRange } from "@/lib/labels";
import type { HomeEvent } from "@/modules/events/home-page";
import styles from "./home.module.css";
import { SeasonArt } from "./season-art";

/** Düzenleyicinin yüklediği kapak varsa o, yoksa mevsim çizimi görünür. */
function EventPicture({ event, sizes }: { event: HomeEvent; sizes: string }) {
  return event.coverFileId ? <StoredImage fileId={event.coverFileId} alt="" sizes={sizes} className={styles.cover} /> : <SeasonArt season={event.season} />;
}

export function FeaturedEvent({ event }: { event: HomeEvent }) {
  const facts = [
    ["Son başvuru", event.application && formatDayMonth(event.application.endsAt)],
    ["Yarışma", event.jam && formatDayRange(event.jam.startsAt, event.jam.endsAt)],
    ["Yer", event.location],
    ["Kontenjan", event.quotas.map((q) => `${q.capacity} ${CATEGORY_LABELS[q.category].toLocaleLowerCase("tr")}`).join(", ")],
  ].filter(([, value]) => value);
  return (
    <article className={styles.featured} data-season={event.season}>
      <EventPicture event={event} sizes="(min-width: 900px) 500px, 100vw" />
      <div className={styles.body}>
        <p className={styles.state}>{event.state}</p>
        <h3><Link href={`/etkinlik/${event.slug}`} className={styles.wholeCard}>{event.name}</Link></h3>
        {event.description && <p className="line-clamp-4 whitespace-pre-line">{event.description}</p>}
        {facts.length > 0 && <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
        {/* Başlıktaki bağlantı bütün kartı kaplar. */}
        <p aria-hidden><span className={styles.cardLink}>Program ve ayrıntılar</span></p>
      </div>
    </article>
  );
}

export function EventCard({ event }: { event: HomeEvent }) {
  return (
    <li className={styles.card} data-season={event.season}>
      <EventPicture event={event} sizes="(min-width: 900px) 240px, 40vw" />
      <div className={styles.body}>
        <p className={styles.state}>{event.state}</p>
        <h3><Link href={`/etkinlik/${event.slug}`} className={styles.wholeCard}>{event.name}</Link></h3>
        <p className="line-clamp-3">{event.description ?? [event.year, event.location].filter(Boolean).join(", ")}</p>
      </div>
    </li>
  );
}

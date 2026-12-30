import Link from "next/link";
import type { Season } from "@/modules/events/home-page";
import { STOPS, stopState } from "@/modules/events/street";
import styles from "./event-list.module.css";
import seasons from "./seasons.module.css";

export type ListedEvent = { id: string; name: string; note: string; season: Season; /** `currentStop` sonucu. */ current: number };

/** Paneldeki etkinlikler: yedi ağaç yedi duraktır; geçilenlerin ağacı renkli, sıradakiler gölgedir. */
export function EventList({ events }: { events: ListedEvent[] }) {
  return (
    <ul className={styles.list}>
      {events.map(({ id, name, note, season, current }) => (
        <li key={id} className={`${styles.event} ${seasons.season}`} data-season={season}>
          <div className={styles.text}>
            <h3>{name}</h3>
            <p>{note}</p>
            <p className="font-semibold">{STOPS[current] ? `Şu an: ${STOPS[current].name}` : current < 0 ? "Başlamadı" : "Tamamlandı"}</p>
          </div>
          <ol className={styles.trees} aria-hidden>
            {STOPS.map((stop, i) => <li key={stop.slug} data-state={stopState(i, current)}><i /><span>{stop.name}</span></li>)}
          </ol>
          <Link href={`/etkinlikler/${id}`} prefetch={false} className={`button ${styles.open}`} aria-label={`Aç: ${name}`}>Aç</Link>
        </li>
      ))}
    </ul>
  );
}

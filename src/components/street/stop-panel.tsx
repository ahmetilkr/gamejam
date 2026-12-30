"use client";

import Link from "next/link";
import { useSelectedStop, type StreetStop } from "./street-map";
import styles from "./street.module.css";

/** Sokakta seçili durağın adı ve sayfaları. */
export function StopPanel({ stops, children }: { stops: StreetStop[]; children?: React.ReactNode }) {
  const stop = stops[useSelectedStop(stops)];
  return (
    <section aria-labelledby="durak" className={styles.panel}>
      <h2 id="durak" aria-live="polite">{stop.name}</h2>
      {children}
      {stop.pages.length === 0 ? <p>Bu durakta senin yapacağın bir iş yok.</p> : (
        <ul>
          {stop.pages.map((p) => <li key={p.href}><Link href={p.href} prefetch={false} className="button button-quiet">{p.label} {p.count && <span className={styles.count}>{p.count}<span className="sr-only"> bekleyen iş</span></span>}</Link></li>)}
        </ul>
      )}
    </section>
  );
}

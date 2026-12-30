"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { SeasonArt } from "@/components/home/season-art";
import { SEASONS } from "@/components/home/seasons";
import { StoredImage } from "@/components/stored-image";
import { useMotionPaused } from "@/lib/motion";
import type { Season } from "@/modules/events/home-page";
import styles from "./archive.module.css";

export type ArchivedEvent = {
  id: string; slug: string; name: string; year: number; topic: string | null; season: Season; coverFileId: string | null;
  /** Kartuşun rengi etkinliğin vurgu rengidir. */
  color: string; ink: string; participants: number; games: number; winner: string | null; otherGames: string[];
};
/** Raf birkaç etkinlikle de dolu görünsün diye boş yuvalar gösterilir. */
const SHELF_SIZE = 6;
const SLOT_WIDTH = 112;
const cartridgeStyle = (event: ArchivedEvent) => ({ "--body": event.color, "--body-ink": event.ink }) as CSSProperties;

/** Rafta seçilen kartuş konsola uçar, yerine oturur, sonra televizyon açılır. */
export function ArchiveShelf({ events }: { events: ArchivedEvent[] }) {
  const [selectedId, setSelectedId] = useState(events[0].id);
  /** Televizyonda görünen; kartuş yerine oturunca değişir. */
  const [shownId, setShownId] = useState(events[0].id);
  const [isLoading, setIsLoading] = useState(false);
  const isCalm = useMotionPaused();
  const flight = useRef(0);
  const ghost = useRef<HTMLElement | null>(null);
  const television = useRef<HTMLDivElement>(null);
  const console_ = useRef<HTMLDivElement>(null);
  const plugged = useRef<HTMLDivElement>(null);
  const shown = events.find((e) => e.id === shownId) ?? events[0];
  useEffect(() => () => { flight.current++; ghost.current?.remove(); }, []);

  async function plug(id: string, cartridge: HTMLElement) {
    const turn = ++flight.current;
    const isStale = () => turn !== flight.current;
    ghost.current?.remove();
    const isNarrow = window.innerWidth < 960;
    if (isCalm) {
      setSelectedId(id); setShownId(id); setIsLoading(false);
      if (isNarrow) television.current!.scrollIntoView({ block: "start" });
      return;
    }
    const from = cartridge.getBoundingClientRect();
    const copy = cartridge.cloneNode(true) as HTMLElement;
    copy.removeAttribute("aria-pressed");
    copy.tabIndex = -1;
    copy.classList.add(styles.flying);
    copy.style.width = `${from.width}px`;
    setSelectedId(id);
    setIsLoading(true);
    if (!isLoading) await plugged.current!.animate([{ transform: "none" }, { transform: "translateY(-84px)" }], { duration: 240, easing: "steps(7)", fill: "forwards" }).finished;
    if (isStale()) return;

    // Kopya konsola göre konumlanır; uçarken sayfa kaysa da yuvayı bulur.
    const base = console_.current!;
    const to = base.getBoundingClientRect();
    const border = base.clientLeft;
    const layer = document.createElement("div");
    layer.className = styles.flight;
    layer.setAttribute("aria-hidden", "true");
    layer.append(copy);
    base.append(layer);
    ghost.current = layer;
    if (isNarrow) television.current!.scrollIntoView({ behavior: "smooth", block: "start" });
    const scale = SLOT_WIDTH / from.width;
    const start = [from.left - to.left - border, from.top - to.top - border];
    const end = [(base.clientWidth - SLOT_WIDTH) / 2, -from.height * scale - 26];
    const place = (x: number, y: number, z: number, angle: number) => `translate(${x}px, ${y}px) rotate(${angle}deg) scale(${z})`;
    await copy.animate([
      { transform: place(start[0], start[1], 1, 0), easing: "ease-out" },
      { transform: place(start[0], start[1] - 46, 1.06, -4), offset: 0.22, easing: "cubic-bezier(.45,0,.3,1)" },
      { transform: place(end[0], end[1] - 34, scale, 3), offset: 0.86, easing: "ease-out" },
      { transform: place(end[0], end[1], scale, 0) },
    ], { duration: isNarrow ? 1000 : 850, fill: "forwards" }).finished;
    if (isStale()) return;
    // Yuvaya giren kısım görünmez olur.
    layer.classList.add(styles.entering);
    await copy.animate([{ transform: place(end[0], end[1], scale, 0) }, { transform: place(end[0], -44, scale, 0) }], { duration: 200, easing: "cubic-bezier(.6,0,.9,.4)", fill: "forwards" }).finished;
    if (isStale()) return;
    base.animate([{ transform: "none" }, { transform: "translateY(5px)" }, { transform: "translateY(-2px)" }, { transform: "none" }], { duration: 180 });
    await new Promise((resolve) => setTimeout(resolve, 170));
    if (isStale()) return;
    for (const animation of plugged.current!.getAnimations()) animation.cancel();
    setShownId(id);
    setIsLoading(false);
    layer.remove();
  }

  const facts = [["Tema", shown.topic], ["Kazanan", shown.winner], ["Katılımcı", shown.participants], ["Oyun", shown.games]].filter(([, value]) => value !== null);
  return (
    <>
      <div ref={television} className={styles.show}>
        <div>
          <div className={styles.television}>
            <div className={styles.screen} data-off={isLoading || undefined}>
              <div key={shown.id} className={styles.picture}>
                {shown.coverFileId ? <StoredImage fileId={shown.coverFileId} alt="" sizes="560px" className={styles.cover} priority /> : <SeasonArt season={shown.season} />}
                <p aria-hidden>{shown.topic ?? shown.name}</p>
              </div>
            </div>
            <div className={styles.knobs} aria-hidden><i /><i /><u /></div>
          </div>
          <div ref={console_} className={styles.console} data-lit={!isLoading || undefined} aria-hidden>
            <div className={styles.slot}><div ref={plugged} style={cartridgeStyle(shown)} data-empty={isLoading || undefined} /></div>
          </div>
        </div>
        <div className={styles.details} aria-live="polite">
          <h2>{shown.name}</h2>
          <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          {shown.otherGames.length > 0 && <p>Diğer oyunlardan: {shown.otherGames.join(", ")}.</p>}
          <Link href={`/etkinlik/${shown.slug}`} className={styles.open} aria-label={`Etkinliğe git: ${shown.name}`}>Etkinliğe git</Link>
        </div>
      </div>
      <ul className={styles.shelf} aria-label="Etkinlik kartuşları">
        {events.map((e) => (
          <li key={e.id}>
            <button type="button" className={styles.cartridge} style={cartridgeStyle(e)} aria-pressed={e.id === selectedId} onClick={(event) => void plug(e.id, event.currentTarget)}>
              {e.coverFileId ? <StoredImage fileId={e.coverFileId} alt="" sizes="160px" />
                // eslint-disable-next-line @next/next/no-img-element -- 3 KB'lık piksel çizim
                : <img src={SEASONS[e.season].image.src} alt="" />}
              <strong>{e.name}</strong> <span>{e.year}</span>
            </button>
          </li>
        ))}
        {Array.from({ length: Math.max(0, SHELF_SIZE - events.length) }, (_, i) => <li key={i} aria-hidden data-vacant><span /></li>)}
      </ul>
    </>
  );
}

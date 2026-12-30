"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMotionPaused } from "@/lib/motion";
import type { StopState } from "@/modules/events/street";
import type { CharacterId } from "../arcade/characters";
import { PendingMark } from "../pending-mark";
import styles from "./street.module.css";
import { useWalker } from "./use-walker";
import { WalkerFigure } from "./walker-figure";

export type StreetPage = { href: string; label: string; count?: number };
export type StreetStop = { slug: string; name: string; state: StopState; pages: StreetPage[] };
export type StreetGroup = { name: string; pages: StreetPage[] };

const STATE_LABELS: Record<StopState, string> = { past: "Bitti", now: "Şimdi", next: "Sırada" };
/** Oturum sayfalarının menüde karşılığı yoktur; kampın içindedirler. */
const HIDDEN_PAGES: Record<string, string> = { oturumlar: "kamp" };
const total = (pages: StreetPage[]) => pages.reduce((sum, p) => sum + (p.count ?? 0), 0);
const positionOf = (index: number, count: number) => ((index + 0.5) / count) * 100;
/** Sunucuda çizilirken uyarı vermesin; tarayıcıda boyamadan önce çalışır. */
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Adresteki `?durak=`; yoksa etkinliğin şu anki durağı. */
export function useSelectedStop(stops: StreetStop[]) {
  const slug = useSearchParams().get("durak");
  const asked = stops.findIndex((s) => s.slug === slug);
  if (asked >= 0) return asked;
  const now = stops.findIndex((s) => s.state === "now");
  return now >= 0 ? now : stops.every((s) => s.state === "past") ? stops.length - 1 : 0;
}

/** Etkinliğin yolu: tabelalar menüdür, karakter açık olan durağa yürür. */
export function StreetMap({ base, title, note, publicLink, stops, groups, walker }: {
  base: string; title: string; note: string; publicLink?: { href: string; label: string }; stops: StreetStop[]; groups: StreetGroup[]; walker: CharacterId;
}) {
  const path = usePathname();
  const isHome = path === base;
  const isCurrent = ({ href }: StreetPage) => path === href || path.startsWith(`${href}/`);
  const asked = useSelectedStop(stops);
  const segment = path.slice(base.length + 1).split("/")[0];
  const open = stops.findIndex((s) => s.pages.some(isCurrent) || s.slug === HIDDEN_PAGES[segment]);
  const group = isHome || open >= 0 ? undefined : groups.find((g) => g.pages.some(isCurrent));
  // Basılan durağa sayfa gelmeden yürümeye başlar; adres değişince gerçek yer geçerlidir.
  const [leaving, setLeaving] = useState<{ from: string; to: number } | null>(null);
  if (leaving && leaving.from !== path) setLeaving(null);
  const selected = leaving?.from === path ? leaving.to : !isHome && open >= 0 ? open : asked;
  const siblings = isHome ? [] : (open >= 0 ? stops[open].pages : group?.pages ?? []);
  const page = siblings.find((p) => p.href === path);

  const rail = useRef<HTMLDivElement>(null);
  const isPaused = useMotionPaused();
  const isPlaced = useRef(false);
  useEffect(() => {
    const box = rail.current!;
    if (box.scrollWidth > box.clientWidth) box.scrollTo({ left: (positionOf(selected, stops.length) / 100) * box.scrollWidth - box.clientWidth / 2, behavior: isPlaced.current && !isPaused ? "smooth" : "instant" });
    isPlaced.current = true;
  }, [selected, stops.length, isPaused]);

  return (
    <div className={styles.street} data-home={isHome || undefined}>
      <div className={styles.plate}>
        <div><h1>{isHome ? title : <Link href={base} prefetch={false}>{title}</Link>}</h1><p>{note}</p></div>
        <nav aria-label="Her zaman açık bölümler">
          <ul>
            {groups.map((g) => <li key={g.name}><Link href={g.pages[0].href} prefetch={false} aria-current={g === group ? "true" : undefined}>{g.name}<PendingMark /></Link></li>)}
            {publicLink && <li><Link href={publicLink.href} prefetch={false}>{publicLink.label}</Link></li>}
          </ul>
        </nav>
      </div>
      <div ref={rail} className={styles.rail}>
        <nav aria-label="Etkinliğin durakları" className={styles.scene}>
          <div className={styles.lane}>
            <ol>
              {stops.map((s, i) => {
                const own = `${base}?durak=${s.slug}`;
                const count = total(s.pages);
                return (
                  <li key={s.slug}>
                    <Link href={!isHome && s.pages.length > 0 ? s.pages[0].href : own} prefetch={false} className={styles.stop} data-state={s.state} data-selected={i === selected || undefined}
                      aria-current={isHome ? (i === asked ? "true" : undefined) : i === open ? "true" : undefined}
                      onClick={(e) => {
                        // Durağın sayfaları zaten ekrandadır; sunucuya gitmeden adres değişir. Yeni sekmede açma tuşlarına dokunulmaz.
                        if (!isHome || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                        e.preventDefault();
                        window.history.replaceState(null, "", own);
                      }}
                      onNavigate={() => setLeaving({ from: path, to: i })}>
                      {s.name} <small>{STATE_LABELS[s.state]}</small>
                      {count > 0 && <> <span className={styles.count}>{count}<span className="sr-only"> bekleyen iş</span></span></>}
                    </Link>
                  </li>
                );
              })}
            </ol>
            <Walker index={selected} count={stops.length} initial={walker} isPaused={isPaused} />
          </div>
        </nav>
      </div>
      {!isHome && (
        <div className={styles.inner}>
          <nav aria-label={group ? `${group.name} sayfaları` : "Duraktaki sayfalar"}>
            <ul className={styles.tabs}>
              <li><Link href={open >= 0 ? `${base}?durak=${stops[open].slug}` : base} prefetch={false} className="button button-quiet">Sokağa dön</Link></li>
              {siblings.map((p) => (
                <li key={p.href}><Link href={p.href} prefetch={false} aria-current={isCurrent(p) ? "page" : undefined} className="button button-quiet">{p.label}<PendingMark /></Link></li>
              ))}
            </ul>
          </nav>
          {page && <h2 className={styles.pageTitle}>{page.label}</h2>}
        </div>
      )}
    </div>
  );
}

/** Bir duraktan ötekine yürür. Geriye giderken yüzünü o yöne döner; varınca yeniden öne bakar. */
function Walker({ index, count, initial, isPaused }: { index: number; count: number; initial: CharacterId; isPaused: boolean }) {
  const id = useWalker(initial);
  const box = useRef<HTMLDivElement>(null);
  const walk = useRef<{ from: number; to: number; animation?: Animation }>(null);
  useBeforePaint(() => {
    const element = box.current!;
    const last = walk.current;
    const to = positionOf(index, count);
    if (last?.to === to && !isPaused) return;
    // Yoldayken başka durağa basılırsa olduğu yerden devam eder.
    const progress = last?.animation?.effect?.getComputedTiming().progress ?? 1;
    const from = last ? last.from + (last.to - last.from) * progress : to;
    last?.animation?.cancel();
    delete element.dataset.walking;
    walk.current = { from: to, to };
    if (from === to || isPaused) return;
    element.dataset.walking = to < from ? "left" : "right";
    const animation = element.animate([{ left: `${from}%` }, { left: `${to}%` }], { duration: Math.min(1700, 350 + Math.abs(to - from) * 24), easing: "linear" });
    walk.current = { from, to, animation };
    animation.onfinish = () => { walk.current = { from: to, to }; delete element.dataset.walking; };
  }, [index, count, isPaused]);
  return <div ref={box} data-testid="yuruyen" className={styles.walker} data-paused={isPaused || undefined} style={{ left: `${positionOf(index, count)}%` }}><WalkerFigure id={id} /></div>;
}

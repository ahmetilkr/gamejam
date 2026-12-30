import type { CSSProperties, ReactNode } from "react";
import { gardenImage } from "@/components/application/gardens";
import { SeasonGarden } from "@/components/application/season-garden";
import { EventTheme } from "@/components/event-theme";
import { MotionButton } from "@/components/home/view-controls";
import { PublicHeader } from "@/components/public-header";
import { StoredImage } from "@/components/stored-image";
import type { eventThemes } from "@/db/schema";
import { formatDateTime, PHASE_LABELS } from "@/lib/labels";
import { seasonOf } from "@/modules/events/home-page";
import { DEFAULT_COLORS, readableOn, type HeroStyle } from "@/modules/events/theme-options";
import styles from "./event-home.module.css";
import { COLUMNS, tileSpans } from "./tile-spans";

type Theme = Pick<typeof eventThemes.$inferSelect, "colors" | "fontFamily" | "backgroundFileId" | "logoFileId" | "coverFileId"> | undefined;
type PageProps = { name: string; jamStart: Date | undefined; theme: Theme; hero: HeroStyle; notice?: ReactNode; /** Büyük kutuda adın altı. */ intro?: ReactNode; /** Büyük kutunun yanındaki kutular. */ side: ReactNode; children: ReactNode };

/** Etkinliğin genel sayfası ve arşiv sayfası: arkada mevsim bahçesi, önde renkli kutular. Yüklenen kapak büyük kutuda, yüklenen arka plan deseni bahçenin yerinde görünür. */
export function EventTilePage({ name, jamStart, theme, hero, notice, intro, side, children }: PageProps) {
  const hasPattern = Boolean(theme?.backgroundFileId);
  const isDay = readableOn(theme?.colors.background ?? DEFAULT_COLORS.background) !== "#ffffff";
  const season = seasonOf(name, jamStart);
  const cover = hero === "plain" ? null : theme?.coverFileId ?? null;
  const isSplit = Boolean(cover) && hero === "split";
  const hasSide = Boolean(side);
  return (
    <EventTheme theme={theme}>
      <div className={styles.page} data-season={season}>
        {!hasPattern && <SeasonGarden season={season} isDay={isDay} hasOwnBackground={false} />}
        <PublicHeader>{!hasPattern && <MotionButton />}</PublicHeader>
        {notice}
        <main className={styles.grid}>
          <header className={`${styles.tile} ${styles.hero}`} data-split={isSplit || undefined} data-cover={(cover && !isSplit) || undefined} style={{ "--span": hasSide ? 8 : COLUMNS, ...(!cover && { backgroundImage: gardenImage(season, isDay) }) } as CSSProperties}>
            {cover && <StoredImage fileId={cover} alt="" sizes="(min-width: 900px) 800px, 100vw" className={styles.cover} priority />}
            <div className={styles.intro}>
              {theme?.logoFileId && <StoredImage fileId={theme.logoFileId} alt={`${name} logosu`} sizes="160px" className={styles.logo} priority />}
              <h1 data-long={name.length > 20 || undefined}>{name}</h1>
              {intro}
            </div>
          </header>
          {hasSide && <div className={styles.side}>{side}</div>}
          {children}
        </main>
      </div>
    </EventTheme>
  );
}

/** Kutunun rengi. `accent` etkinliğin vurgu rengi, `surface` yüzey rengidir; ötekiler mevsime göre değişir. */
export type Tone = "surface" | "accent" | "deep" | "cool" | "light" | "cream";
export function Tile({ title, tone = "surface", className = "", children }: { title: string; tone?: Tone; className?: string; children: ReactNode }) {
  return <section className={`${styles.tile} ${className}`} data-tone={tone}><h2>{title}</h2>{children}</section>;
}

export type TileSection = { key: string; title: string; content: ReactNode; /** 12 sütundan kaçı; satırda yer kalırsa büyür. */ size: number; tone?: Tone };
export function TileSections({ sections }: { sections: TileSection[] }) {
  const spans = tileSpans(sections.map((s) => s.size));
  return sections.map((s, i) => (
    <section key={s.key} className={styles.tile} data-tone={s.tone ?? "surface"} style={{ "--span": spans[i] } as CSSProperties} aria-labelledby={`bolum-${s.key}`}>
      <h2 id={`bolum-${s.key}`}>{s.title}</h2>
      {s.content}
    </section>
  ));
}

type Phase = { type: keyof typeof PHASE_LABELS; startsAt: Date; endsAt: Date };
/** Aşamalar aynı ölçekte çubuklardır; uzunluk süreyi, yer sırayı gösterir. */
export function PhaseBars({ phases, now }: { phases: Phase[]; now: Date | null }) {
  const start = Math.min(...phases.map((p) => +p.startsAt));
  const length = Math.max(1, Math.max(...phases.map((p) => +p.endsAt)) - start);
  const percent = (ms: number) => `${Math.round((ms / length) * 1000) / 10}%`;
  return (
    <dl className={styles.phases}>
      {phases.map((p) => (
        <div key={p.type}>
          <dt>{PHASE_LABELS[p.type]}{now && p.startsAt <= now && now < p.endsAt && <span className={styles.now}>Şu an</span>}</dt>
          <dd>{formatDateTime(p.startsAt)} – {formatDateTime(p.endsAt)}</dd>
          <dd className={styles.bar} aria-hidden><i style={{ left: `min(${percent(+p.startsAt - start)}, 100% - 10px)`, width: percent(+p.endsAt - +p.startsAt) }} /></dd>
        </div>
      ))}
    </dl>
  );
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).map((word) => [...word][0].toLocaleUpperCase("tr")).filter((_, i, all) => i === 0 || i === all.length - 1).join("");
export function People({ names }: { names: string[] }) {
  return <ul className={styles.people}>{names.map((n) => <li key={n}><span aria-hidden>{initials(n)}</span>{n}</li>)}</ul>;
}

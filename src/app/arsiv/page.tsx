import type { Metadata } from "next";
import { ArchiveShelf, type ArchivedEvent } from "@/components/archive/archive-shelf";
import styles from "@/components/archive/archive.module.css";
import { Field, SelectField } from "@/components/form";
import { Pagination } from "@/components/pagination";
import { SiteHeader } from "@/components/site-header";
import { getDb } from "@/db/client";
import { readParams } from "@/lib/search-params";
import { listArchive } from "@/modules/archive/archive";
import { seasonOf } from "@/modules/events/home-page";
import { PAST_DEFAULT_COLORS, readableOn } from "@/modules/events/theme-options";

export const metadata: Metadata = { title: "Arşiv" };

function toCartridge({ id, slug, summary: a, theme }: Awaited<ReturnType<typeof listArchive>>["rows"][number]): ArchivedEvent {
  const winner = a.results?.ranking.find((r) => r.rank === 1);
  const jam = a.phases.find((p) => p.type === "jam");
  const color = theme.colors.accent ?? PAST_DEFAULT_COLORS.accent;
  return {
    id, slug, name: a.name, year: a.year, topic: a.topic || null, season: seasonOf(a.name, jam && new Date(jam.startsAt)), coverFileId: theme.coverFileId ?? null,
    color, ink: readableOn(color), participants: a.stats.participants, games: a.stats.games, winner: winner ? `${winner.name}, ${winner.team}` : null,
    otherGames: a.games.map((g) => g.name).filter((name) => name !== winner?.name).slice(0, 3),
  };
}

export default async function ArchiveListPage({ searchParams }: PageProps<"/arsiv">) {
  const read = readParams(await searchParams);
  const [query, year] = [read.text("ara").trim(), read.number("yil")];
  const { rows, total, page, pageCount, years } = await listArchive(getDb(), { query, year: year && year >= 2000 && year <= 2200 ? year : undefined, page: read.page() });
  const events = rows.map(toCartridge);
  return (
    <>
      <SiteHeader />
      <main className={styles.page}>
        <div>
          <div className={styles.head}>
            <h1>Arşiv</h1>
            <form>
              <Field label="Etkinlik, tema, oyun veya takım" name="ara" type="search" defaultValue={query} maxLength={100} />
              <SelectField label="Yıl" name="yil" placeholder="Hepsi" defaultValue={year?.toString()} options={years.map((y) => ({ value: String(y), label: String(y) }))} />
              <button className="button button-quiet">Ara</button>
            </form>
          </div>
          <p role="status" className={styles.count}>{total > 0 ? `${total} etkinlik. Televizyonda açmak için raftan bir kartuş seç.` : query || year ? "Bu aramaya uyan etkinlik yok. Başka bir kelime dene." : "Henüz arşivlenmiş etkinlik yok."}</p>
          {/* Arama değişince raf ilk kartuşla yeniden başlar. */}
          {events.length > 0 && <ArchiveShelf key={events.map((e) => e.id).join()} events={events} />}
          <Pagination path="/arsiv" query={{ ara: query, yil: year?.toString() }} page={page} pageCount={pageCount} />
        </div>
      </main>
    </>
  );
}

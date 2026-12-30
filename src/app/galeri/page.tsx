import type { Metadata } from "next";
import Link from "next/link";
import { Field, SelectField } from "@/components/form";
import styles from "@/components/gallery/gallery.module.css";
import { PhotoTimeline, type Photo } from "@/components/gallery/photo-timeline";
import { Pagination } from "@/components/pagination";
import { SiteHeader } from "@/components/site-header";
import { getDb } from "@/db/client";
import { dayRange } from "@/lib/day-range";
import { formatDateTime } from "@/lib/labels";
import { readParams } from "@/lib/search-params";
import { getJamPeriod, listGalleryEvents, listPosts, type MediaPost } from "@/modules/media/media";
import { buildTimeline } from "@/modules/media/timeline";

export const metadata: Metadata = { title: "Galeri" };
const POSTS_PER_TIMELINE = 60;

/** Paylaşımın açıklaması ve beğenisi ilk dosyasında, sonrakilerde kendi metni görünür. */
const toPhotos = (post: MediaPost): Photo[] => post.items.map((item, i) => ({
  fileId: item.fileId, mimeType: item.mimeType, alt: item.altText ?? post.caption ?? "Etkinlikten bir kare", caption: i === 0 ? post.caption : item.altText,
  details: [post.album, formatDateTime(item.takenAt ?? post.createdAt), post.tags.length > 0 && `Etiketlenenler: ${post.tags.join(", ")}`].filter(Boolean).join(", "), likes: i === 0 ? post.likes : 0, time: +(item.takenAt ?? post.createdAt),
}));

/** Bir etkinliğin herkese açık paylaşımları, çekildikleri saate göre; etkinlik ve tarihe göre süzülür (15.9). */
export default async function GalleryPage({ searchParams }: PageProps<"/galeri">) {
  const read = readParams(await searchParams);
  const events = await listGalleryEvents(getDb());
  const slug = read.oneOf("etkinlik", events.map((e) => e.slug));
  const event = events.find((e) => e.slug === slug) ?? events[0];
  const [first, last] = [read.text("ilk"), read.text("son")];
  const range = dayRange(first, last);
  const [{ posts, page, pageCount }, jam] = event
    ? await Promise.all([listPosts(getDb(), null, { eventId: event.id, ...range, page: read.page(), listedOnly: true, perPage: POSTS_PER_TIMELINE }), getJamPeriod(getDb(), event.id)])
    : [{ posts: [], page: 1, pageCount: 1 }, null];
  // Paylaşımdaki dosyalar ayrı günlerde çekilmiş olabilir; seçilen günlerin dışındakiler çizgiye girmez.
  const timeline = buildTimeline(posts.flatMap(toPhotos).filter((p) => (!range.from || p.time >= +range.from) && (!range.to || p.time < +range.to)));
  const jamHours = jam && Math.round((jam.end - jam.start) / 3600_000);
  return (
    <>
      <SiteHeader />
      <main className={styles.page}>
        <div className={styles.head}>
          <div>
            <div>
              <h1>Galeri</h1>
              {event && <p>{event.name}{jamHours ? `, ${jamHours > 72 ? `${Math.round(jamHours / 24)} gün` : `${jamHours} saat`}` : ""}</p>}
            </div>
            {event && (
              <form>
                <SelectField label="Etkinlik" name="etkinlik" defaultValue={event.slug} options={events.map((e) => ({ value: e.slug, label: e.name.includes(String(e.year)) ? e.name : `${e.name}, ${e.year}` }))} />
                <Field label="İlk gün" name="ilk" type="date" defaultValue={first} />
                <Field label="Son gün" name="son" type="date" defaultValue={last} />
                <button className="button button-quiet">Göster</button>
              </form>
            )}
          </div>
        </div>
        {/* Etkinlik veya sayfa değişince çizgi baştan başlar. */}
        {timeline.stops.length > 0 && <PhotoTimeline key={timeline.stops.map((s) => s.time).join()} timeline={timeline} jam={jam} />}
        <div className={styles.foot}>
          {timeline.stops.length === 0 && <p className="panel">{event ? "Bu seçimde paylaşım yok." : "Henüz paylaşım yok."}</p>}
          {event && <p><Link href={`/etkinlik/${event.slug}/medya`} className="link">Bu etkinliğin fotoğraflarını liste olarak gör</Link></p>}
          <Pagination path="/galeri" query={{ etkinlik: event?.slug, ilk: first, son: last }} page={page} pageCount={pageCount} />
        </div>
      </main>
    </>
  );
}

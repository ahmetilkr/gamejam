import type { Metadata } from "next";
import { Field, SelectField } from "@/components/form";
import { MediaCard } from "@/components/media-card";
import { Pagination } from "@/components/pagination";
import { PublicHeader } from "@/components/public-header";
import { getDb } from "@/db/client";
import { dayRange } from "@/lib/day-range";
import { readParams } from "@/lib/search-params";
import { listGalleryEvents, listPosts } from "@/modules/media/media";

export const metadata: Metadata = { title: "Galeri" };

/** Bütün etkinliklerin herkese açık paylaşımları; etkinlik ve tarihe göre süzülür (15.9). */
export default async function GalleryPage({ searchParams }: PageProps<"/galeri">) {
  const read = readParams(await searchParams);
  const events = await listGalleryEvents(getDb());
  const slug = read.oneOf("etkinlik", events.map((e) => e.slug));
  const { posts, page, pageCount } = await listPosts(getDb(), null, { eventId: events.find((e) => e.slug === slug)?.id, ...dayRange(read.text("ilk"), read.text("son")), page: read.page(), listedOnly: true });
  return (
    <>
      <PublicHeader />
      <main className="mx-auto w-full max-w-5xl px-5 py-14">
        <h1 className="mb-8 text-4xl font-bold tracking-tight">Galeri</h1>
        <form className="mb-8 flex flex-wrap items-end gap-4">
          <SelectField label="Etkinlik" name="etkinlik" placeholder="Hepsi" defaultValue={slug} options={events.map((e) => ({ value: e.slug, label: `${e.name}, ${e.year}` }))} />
          <Field label="İlk gün" name="ilk" type="date" defaultValue={read.text("ilk")} />
          <Field label="Son gün" name="son" type="date" defaultValue={read.text("son")} />
          <button className="button button-quiet">Süz</button>
        </form>
        {posts.length === 0 ? <p className="panel">Bu seçimde paylaşım yok.</p> : <ul className="grid items-start gap-6 md:grid-cols-2">{posts.map((p) => <MediaCard key={p.id} post={p} showEvent />)}</ul>}
        <Pagination path="/galeri" query={{ etkinlik: slug, ilk: read.text("ilk"), son: read.text("son") }} page={page} pageCount={pageCount} />
      </main>
    </>
  );
}

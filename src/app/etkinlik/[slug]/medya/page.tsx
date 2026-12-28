import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EventTheme } from "@/components/event-theme";
import { MediaCard } from "@/components/media-card";
import { Pagination } from "@/components/pagination";
import { PublicHeader } from "@/components/public-header";
import { getDb } from "@/db/client";
import { readParams } from "@/lib/search-params";
import { listAlbums, listPosts } from "@/modules/media/media";
import { loadPage } from "../load-page";

export const metadata: Metadata = { title: "Fotoğraflar" };

export default async function EventMediaPage({ params, searchParams }: PageProps<"/etkinlik/[slug]/medya">) {
  const page = await loadPage((await params).slug);
  if (!page) notFound();
  const read = readParams(await searchParams);
  const albums = await listAlbums(getDb(), null, page.event.id);
  const albumId = read.oneOf("album", albums.map((a) => a.id));
  const { posts, page: current, pageCount } = await listPosts(getDb(), null, { eventId: page.event.id, albumId, page: read.page() });
  const path = `/etkinlik/${page.event.slug}/medya`;
  return (
    <EventTheme theme={page.theme}>
      <PublicHeader />
      <main className="mx-auto max-w-5xl px-5 py-10">
        <p><Link href={`/etkinlik/${page.event.slug}`} className="link">{page.event.name}</Link></p>
        <h1 className="mb-6 text-4xl font-bold tracking-tight">Fotoğraflar</h1>
        {albums.length > 0 && <nav aria-label="Albümler" className="mb-6 flex flex-wrap gap-3">{[{ id: undefined, title: "Hepsi" }, ...albums].map((a) => <Link key={a.id ?? "hepsi"} href={a.id ? `${path}?album=${a.id}` : path} aria-current={a.id === albumId ? "page" : undefined} className={`button ${a.id === albumId ? "button-primary" : "button-quiet"}`}>{a.title}</Link>)}</nav>}
        {posts.length === 0 ? <p className="panel">Henüz paylaşım yok.</p> : <ul className="grid items-start gap-6 md:grid-cols-2">{posts.map((p) => <MediaCard key={p.id} post={p} />)}</ul>}
        <Pagination path={path} query={{ album: albumId }} page={current} pageCount={pageCount} />
      </main>
    </EventTheme>
  );
}

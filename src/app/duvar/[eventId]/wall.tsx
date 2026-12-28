"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StoredImage } from "@/components/stored-image";
import type { MediaPost } from "@/modules/media/media";

const SLIDE_SECONDS = 8;
const REFRESH_SECONDS = 15;

/** Paylaşımları sırayla gösterir, yenilerini kendiliğinden alır. */
export function Wall({ posts }: { posts: Pick<MediaPost, "id" | "caption" | "author" | "items">[] }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [isPaused, setPaused] = useState(false);
  useEffect(() => {
    const refresh = setInterval(() => router.refresh(), REFRESH_SECONDS * 1000);
    return () => clearInterval(refresh);
  }, [router]);
  useEffect(() => {
    if (isPaused) return;
    const slide = setInterval(() => setIndex((i) => i + 1), SLIDE_SECONDS * 1000);
    return () => clearInterval(slide);
  }, [isPaused]);

  const slides = posts.flatMap((p) => p.items.map((item) => ({ ...p, item })));
  if (!slides.length) return <p className="place-self-center text-4xl font-bold">İlk paylaşımı sen yap</p>;
  const { item, caption, author } = slides[index % slides.length];
  return (
    <>
      <div className="grid min-h-0 place-items-center">
        {item.mimeType.startsWith("video/")
          ? <video key={item.fileId} src={`/api/dosyalar/${item.fileId}`} autoPlay muted loop playsInline aria-label={item.altText ?? "Paylaşılan video"} className="max-h-full max-w-full rounded-lg object-contain" />
          : <StoredImage key={item.fileId} fileId={item.fileId} alt={item.altText ?? "Paylaşılan fotoğraf"} className="h-full min-h-0 w-full object-contain" priority />}
      </div>
      <div className="flex items-end justify-between gap-6">
        <p className="line-clamp-2 text-3xl"><strong className="text-accent">{author}</strong> {caption}</p>
        <button type="button" className="button button-quiet" onClick={() => setPaused(!isPaused)}>{isPaused ? "Devam et" : "Durdur"}</button>
      </div>
    </>
  );
}

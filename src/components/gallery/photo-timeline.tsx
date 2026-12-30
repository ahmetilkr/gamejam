"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { StoredImage } from "@/components/stored-image";
import { formatDayMonth, formatStopTime } from "@/lib/labels";
import { useMotionPaused } from "@/lib/motion";
import { timeAt, type Timeline } from "@/modules/media/timeline";
import styles from "./gallery.module.css";
import sky from "./images/sehir-24-saat.png";

export type Photo = { fileId: string; mimeType: string; alt: string; caption: string | null; details: string; likes: number; time: number };
const isVideo = (photo: Photo) => photo.mimeType.startsWith("video/");
const videoUrl = (photo: Photo) => `/api/dosyalar/${photo.fileId}`;
const DRAG_THRESHOLD = 6;
/** Kartta açıklamanın ilk satırı, büyütülünce tamamı görünür. */
const titleOf = (photo: Photo) => photo.caption?.split("\n")[0] || photo.alt;

/** Fotoğraflar çekildikleri saatte durur; yana kaydıkça şehirde gün batar, gece olur, sabah gelir. */
export function PhotoTimeline({ timeline: { stops, hours, startHour }, jam }: { timeline: Timeline<Photo>; jam: { start: number; end: number } | null }) {
  const scroller = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const drag = useRef<{ x: number; left: number; hasMoved: boolean } | null>(null);
  const [time, setTime] = useState(stops[0].time);
  const [current, setCurrent] = useState<number | null>(null);
  const isCalm = useMotionPaused();
  const photos = stops.flatMap((s) => s.photos);
  const open = current === null ? null : photos[current];
  const move = (step: number) => setCurrent((c) => (c === null ? c : (c + step + photos.length) % photos.length));

  /** Sayaç kaydırma başında ilk durağı, sonunda son durağı gösterir. */
  function updateClock() {
    const { scrollLeft, scrollWidth, clientWidth } = scroller.current!;
    const progress = scrollWidth > clientWidth ? Math.min(1, scrollLeft / (scrollWidth - clientWidth)) : 0;
    const [first, last] = [stops[0].position, stops.at(-1)!.position];
    setTime(timeAt(stops, first + progress * (last - first)));
  }
  /** Ekranın ortasına göre önceki veya sonraki durağa gider; zaten ortaya yakın olanı atlar. */
  function goToStop(direction: 1 | -1) {
    const element = scroller.current!;
    const offsets = [...element.querySelectorAll<HTMLElement>("[data-stop]")].map((s) => s.offsetLeft - element.clientWidth / 2);
    const limit = element.scrollWidth - element.clientWidth;
    const reachable = offsets.map((o) => Math.min(limit, Math.max(0, o)));
    const nearby = element.clientWidth * 0.15;
    const target = direction > 0 ? reachable.find((o) => o > element.scrollLeft + nearby) ?? limit : reachable.findLast((o) => o < element.scrollLeft - nearby) ?? 0;
    element.scrollTo({ left: target, behavior: isCalm ? "auto" : "smooth" });
  }
  function startDrag(event: PointerEvent) {
    // Dokunmada tarayıcının kendi kaydırması çalışır.
    drag.current = event.pointerType === "mouse" && event.button === 0 ? { x: event.clientX, left: scroller.current!.scrollLeft, hasMoved: false } : null;
  }
  useEffect(() => {
    const onMove = (event: globalThis.PointerEvent) => {
      const d = drag.current;
      if (!d || !(event.buttons & 1)) return;
      if (Math.abs(event.clientX - d.x) > DRAG_THRESHOLD) d.hasMoved = true;
      if (d.hasMoved) scroller.current!.scrollLeft = d.left - (event.clientX - d.x);
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  const jamHour = jam && time >= jam.start && time <= jam.end ? Math.max(1, Math.ceil((time - jam.start) / 3600_000)) : null;
  return (
    <div className={styles.timeline}>
      <div ref={scroller} className={styles.scroller} tabIndex={0} role="region" aria-label="Zaman çizgisi, ok tuşlarıyla kayar" onScroll={updateClock} onPointerDown={startDrag}
        onClickCapture={(event) => { if (drag.current?.hasMoved) { event.preventDefault(); event.stopPropagation(); } drag.current = null; }}>
        <ol className={styles.track} style={{ "--hours": hours, "--start": startHour, backgroundImage: `url("${sky.src}")` } as CSSProperties}>
          {stops.map((stop, i) => {
            const lead = stop.photos[0];
            const extra = stop.photos.length - 1;
            return (
              <li key={lead.fileId} data-stop data-stack={extra > 0 || undefined} style={{ "--at": stop.position } as CSSProperties}>
                <h2>{formatStopTime(stop.time)}</h2>
                <div className={styles.photo}>
                  {isVideo(lead) ? <video src={videoUrl(lead)} preload="metadata" muted aria-label={lead.alt} /> : <StoredImage fileId={lead.fileId} alt={lead.alt} sizes="460px" priority={i < 3} />}
                  <button type="button" aria-label={`${isVideo(lead) ? "İzle" : "Büyüt"}: ${titleOf(lead)}${extra > 0 ? `, ${extra} fotoğraf daha` : ""}`}
                    onClick={(e) => { e.currentTarget.focus(); setCurrent(photos.indexOf(lead)); dialog.current!.showModal(); }} />
                  {(extra > 0 || isVideo(lead)) && <span aria-hidden>{[isVideo(lead) && "Video", extra > 0 && `+${extra}`].filter(Boolean).join(" ")}</span>}
                </div>
                <p>{titleOf(lead)}<small>{formatDayMonth(stop.time)}</small></p>
              </li>
            );
          })}
        </ol>
      </div>
      <div className={styles.controls}>
        <p aria-hidden><strong>{formatStopTime(time)}</strong>{jamHour !== null && <span>Yarışmanın {jamHour}. saati</span>}</p>
        <div><button type="button" onClick={() => goToStop(-1)}>Geri</button><button type="button" onClick={() => goToStop(1)}>İleri</button></div>
      </div>
      <dialog ref={dialog} className={styles.dialog} aria-label={open ? titleOf(open) : "Fotoğraf"} onClose={() => setCurrent(null)}
        onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
        onKeyDown={(e) => { if (e.target instanceof HTMLVideoElement) return; if (e.key === "ArrowLeft") move(-1); if (e.key === "ArrowRight") move(1); }}>
        {open && (
          <div>
            {isVideo(open) ? <video key={open.fileId} src={videoUrl(open)} controls aria-label={open.alt} /> : <StoredImage key={open.fileId} fileId={open.fileId} alt={open.alt} sizes="(min-width: 1100px) 1100px, 100vw" priority />}
            <div className={styles.bar}>
              <p>{open.caption && <strong>{titleOf(open)}</strong>}{open.caption?.includes("\n") && <span className={styles.more}>{open.caption.slice(open.caption.indexOf("\n") + 1)}</span>}<span>{open.details}</span>{open.likes > 0 && <span className={styles.likes}><i aria-hidden />{open.likes} beğeni</span>}</p>
              {photos.length > 1 && <><button type="button" className="button button-quiet" onClick={() => move(-1)}>Önceki</button><button type="button" className="button button-quiet" onClick={() => move(1)}>Sonraki</button></>}
              <button type="button" className="button button-quiet" onClick={() => dialog.current!.close()}>Kapat</button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}

"use client";

import { useEffect, useRef } from "react";
import { useMotionPaused } from "@/lib/motion";
import type { Season } from "@/modules/events/home-page";
import styles from "./home.module.css";
import { SEASONS } from "./seasons";

const FALLING = Array.from({ length: 34 }, (_, i) => ({ x: (i * 97) % 320, y: (i * 61) % 180, speed: 0.5 + ((i * 37) % 100) / 100 }));

/** Etkinliğin kapağı yokken görünen mevsim çizimi; yapraklar ve kar yavaşça düşer. */
export function SeasonArt({ season }: { season: Season }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const isPaused = useMotionPaused();
  const { image, colors } = SEASONS[season];
  useEffect(() => {
    const element = canvas.current!;
    const context = element.getContext("2d")!;
    let frame = 0;
    let lastStep = -1;
    const draw = (time: number) => {
      const seconds = time / 1000;
      const step = Math.floor(seconds * 15);
      if (step !== lastStep) {
        lastStep = step;
        context.clearRect(0, 0, element.width, element.height);
        FALLING.forEach((p, i) => {
          context.fillStyle = colors[i % 2];
          const x = p.x + Math.sin(seconds * p.speed + i) * 8 - seconds * 7 * p.speed;
          context.fillRect(Math.floor(((x % 320) + 320) % 320), Math.floor((p.y + seconds * 15 * p.speed) % 186) - 3, Math.sin(seconds * 3 * p.speed + i) > 0 ? 3 : 2, 2);
        });
      }
      if (!isPaused) frame = requestAnimationFrame(draw);
    };
    const visibility = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting) frame = requestAnimationFrame(draw);
    });
    visibility.observe(element);
    return () => { cancelAnimationFrame(frame); visibility.disconnect(); };
  }, [isPaused, colors]);
  return (
    <div className={styles.season} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element -- 3 KB'lık piksel çizim; yeniden boyutlandırmak bulanıklaştırır */}
      <img src={image.src} alt="" width={image.width} height={image.height} loading="lazy" />
      <canvas ref={canvas} width={320} height={180} />
    </div>
  );
}

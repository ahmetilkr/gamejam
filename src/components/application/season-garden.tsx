"use client";

import { useEffect, useRef } from "react";
import { SEASONS } from "@/components/home/seasons";
import { useMotionPaused } from "@/lib/motion";
import type { Season } from "@/modules/events/home-page";
import styles from "./application.module.css";
import { gardenImage } from "./gardens";

const FPS = 15;
/** Çizimin bir pikseli ekranda bu kadar yer kaplar. */
const PIXEL = 4;
const LEAVES = Array.from({ length: 46 }, (_, i) => ({ x: ((i * 97) % 320) / 320, y: ((i * 61) % 180) / 180, speed: 0.5 + ((i * 37) % 100) / 100 }));

/** Formun arkasında sabit duran mevsim bahçesi. Etkinliğin zemini açıksa gündüz, koyuysa gecedir. Yüklenen arka plan varsa yalnız yapraklar düşer. */
export function SeasonGarden({ season, isDay, hasOwnBackground }: { season: Season; isDay: boolean; hasOwnBackground: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const isPaused = useMotionPaused();
  const { colors } = SEASONS[season];
  useEffect(() => {
    const element = canvas.current!;
    const context = element.getContext("2d")!;
    let frame = 0;
    let lastStep = -1;
    const draw = (time: number) => {
      const seconds = time / 1000;
      const step = Math.floor(seconds * FPS);
      if (step !== lastStep) {
        lastStep = step;
        const { width, height } = element;
        context.clearRect(0, 0, width, height);
        LEAVES.slice(0, Math.ceil(width / 6)).forEach((leaf, i) => {
          const x = leaf.x * width + Math.sin(seconds * leaf.speed + i) * 5 - seconds * 4 * leaf.speed;
          const y = (leaf.y * height + seconds * 7 * leaf.speed) % (height + 4);
          context.fillStyle = colors[i % 2];
          context.fillRect(Math.floor(((x % width) + width) % width), Math.floor(y) - 2, Math.sin(seconds * 2 * leaf.speed + i) > 0 ? 2 : 1, 1);
          context.fillRect(Math.floor(((x % width) + width) % width), Math.floor(y) - 1, 1, 1);
        });
      }
      if (!isPaused) frame = requestAnimationFrame(draw);
    };
    const resize = new ResizeObserver(() => {
      element.width = Math.ceil(element.clientWidth / PIXEL);
      element.height = Math.ceil(element.clientHeight / PIXEL);
      lastStep = -1;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    });
    resize.observe(element);
    return () => { cancelAnimationFrame(frame); resize.disconnect(); };
  }, [isPaused, colors]);
  return (
    <div className={styles.garden} style={hasOwnBackground ? undefined : { backgroundImage: gardenImage(season, isDay) }} aria-hidden>
      <canvas ref={canvas} />
    </div>
  );
}

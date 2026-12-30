"use client";

import { useEffect, useRef } from "react";
import { useMotionPaused } from "@/lib/motion";
import { CHARACTERS, type CharacterId } from "../arcade/characters";
import street from "./street.module.css";
import { saveWalker, useWalker } from "./use-walker";
import { WalkerFigure } from "./walker-figure";
import styles from "./walker-row.module.css";

/** Profilin üstü: on karakter sokakta yan yana durur, seçilen öne çıkar. Üst çubuktaki yüzle aynı seçimdir. */
export function WalkerRow({ name, initial }: { name: string; initial: CharacterId }) {
  const current = useWalker(initial);
  const isPaused = useMotionPaused();
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = row.current!;
    const chosen = box.querySelector<HTMLElement>("label:has(:checked)")!;
    if (box.scrollWidth > box.clientWidth) box.scrollLeft = chosen.offsetLeft + chosen.offsetWidth / 2 - box.clientWidth / 2;
  }, [current]);
  return (
    <div className={`${street.street} ${street.greetingBand}`}>
      <div className={`${street.scene} ${street.wide} ${styles.band}`}>
        <div className={styles.place}>
          <div className={street.sign}><h1>{name}</h1><p id="karakter-sec">Karakterini sokaktan seç.</p></div>
          <div ref={row} className={styles.row} role="radiogroup" aria-labelledby="karakter-sec">
            {CHARACTERS.map((c) => (
              <label key={c.id}>
                <input type="radio" name="sokaktaki" value={c.id} checked={c.id === current} onChange={() => saveWalker(c.id)} />
                <WalkerFigure id={c.id} isStill={c.id !== current || isPaused} /><span className="sr-only">{c.look}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

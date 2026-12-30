"use client";

import type { ReactNode } from "react";
import { useMotionPaused } from "@/lib/motion";
import type { CharacterId } from "../arcade/characters";
import styles from "./street.module.css";
import { useWalker } from "./use-walker";
import { WalkerFigure } from "./walker-figure";

/** Panelin üstü: aynı sokakta karşılama tabelası ve kişinin karakteri. */
export function StreetGreeting({ title, walker, children }: { title: string; walker: CharacterId; children: ReactNode }) {
  const id = useWalker(walker);
  const isPaused = useMotionPaused();
  return (
    <div className={`${styles.street} ${styles.greetingBand}`}>
      <div className={`${styles.scene} ${styles.wide}`}>
        <div className={styles.greeting}>
          <div className={styles.sign}><h1>{title}</h1><p>{children}</p></div>
          <div className={styles.walker} data-paused={isPaused || undefined}><WalkerFigure id={id} /></div>
        </div>
      </div>
    </div>
  );
}

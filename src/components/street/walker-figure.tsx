import type { CSSProperties } from "react";
import type { CharacterId } from "../arcade/characters";
import styles from "./street.module.css";
import { HEADS, WALKERS } from "./walker";

/** Boyu `--s` belirler: bir pikselin ekrandaki boyu. `data-walking` taşıyan kapsayıcıda yürür. */
export function WalkerFigure({ id, isStill = false }: { id: CharacterId; isStill?: boolean }) {
  const row = WALKERS.indexOf(id);
  return <span className={styles.figure} data-still={isStill || undefined} style={{ "--row": row, "--head-x": HEADS[row][0], "--head-y": HEADS[row][1] } as CSSProperties} aria-hidden />;
}

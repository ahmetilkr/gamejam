import type { CHARACTERS } from "./characters";
import styles from "./figure.module.css";
import { FIGHTER_SHEETS } from "./images";

/** Karakterin duruşu; `isMoving` ise nefes alır. Boyu `--z` belirler: bir pikselin ekrandaki boyu. */
export function Figure({ character, isMoving = false }: { character: (typeof CHARACTERS)[number]; isMoving?: boolean }) {
  return <span className={styles.figure} data-body={character.body} data-moving={isMoving || undefined} style={{ backgroundImage: `url("${FIGHTER_SHEETS[character.id].src}")` }} aria-hidden />;
}

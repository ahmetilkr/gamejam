"use client";

import { useRef } from "react";
import { CHARACTERS, type CharacterId } from "../arcade/characters";
import styles from "./street.module.css";
import { saveWalker, useWalker } from "./use-walker";
import { WalkerFigure } from "./walker-figure";

/** Üst çubuktaki yüz; basınca sokakta yürüyecek karakter seçilir. */
export function WalkerPicker({ initial }: { initial: CharacterId }) {
  const current = useWalker(initial);
  const dialog = useRef<HTMLDialogElement>(null);
  // Safari tıklanan düğmeye odak vermez; odak önce düğmeye alınır ki pencere kapanınca oraya dönsün.
  return (
    <>
      <button type="button" className={styles.face} aria-label="Karakterini seç" onClick={(e) => { e.currentTarget.focus(); dialog.current!.showModal(); }}><WalkerFigure id={current} isStill /></button>
      <dialog ref={dialog} className={styles.dialog} aria-labelledby="karakter-baslik" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <div className={styles.dialogBody}>
          <h2 id="karakter-baslik">Karakterini seç</h2>
          <p>Sokakta bu karakter yürür. Seçimin yalnızca bu tarayıcıda durur.</p>
          <div className={styles.choices} role="radiogroup" aria-labelledby="karakter-baslik">
            {CHARACTERS.map((c) => (
              <label key={c.id}>
                <input type="radio" name="yuruyen" value={c.id} checked={c.id === current} onChange={() => saveWalker(c.id)} />
                <WalkerFigure id={c.id} isStill={c.id !== current} /><span className="sr-only">{c.look}</span>
              </label>
            ))}
          </div>
          <button type="button" className="button button-primary" onClick={() => dialog.current!.close()}>Tamam</button>
        </div>
      </dialog>
    </>
  );
}

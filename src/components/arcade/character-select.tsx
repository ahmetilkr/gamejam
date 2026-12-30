"use client";

import { useEffect, useRef, useState } from "react";
import { CHARACTERS, STATS, type CharacterId } from "./characters";
import type { PlayerIndex } from "./fight";
import { Figure } from "./figure";
import designerIcon from "./images/dovuscu/rol-tasarimci.png";
import programmerIcon from "./images/dovuscu/rol-programci.png";
import styles from "./character-select.module.css";

const ROLES = [
  { index: 1, name: "Programcı", icon: programmerIcon, text: "Özel atışı kod işareti" },
  { index: 0, name: "Tasarımcı", icon: designerIcon, text: "Özel atışı renk topu" },
] as const;

/** Önce rol, sonra iki rolde de aynı olan on karakter. */
export function CharacterSelect({ onStart, onClose }: { onStart: (role: PlayerIndex, character: CharacterId) => void; onClose: () => void }) {
  const [role, setRole] = useState<PlayerIndex | null>(null);
  const [selectedId, setSelectedId] = useState<CharacterId>(CHARACTERS[0].id);
  const first = useRef<HTMLButtonElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (role === null) first.current?.focus();
    else grid.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
  }, [role]);

  if (role === null) return (
    <div className={styles.panel}>
      <h2>Hangi rolle oynayacaksın?</h2>
      <div className={styles.roles}>
        {ROLES.map(({ index, name, icon, text }, i) => (
          <button key={name} ref={i === 0 ? first : undefined} type="button" onClick={() => {
            // Hiçbir rolün varsayılan bir yüzü olmasın diye ilk karakter rastgele gelir.
            setSelectedId(CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)].id);
            setRole(index);
          }}>
            <span className={styles.icon} style={{ backgroundImage: `url("${icon.src}")` }} aria-hidden />
            <strong>{name}</strong> <span>{text}</span>
          </button>
        ))}
      </div>
      <button type="button" className="button button-quiet" onClick={onClose}>Vazgeç</button>
    </div>
  );

  const selected = CHARACTERS.find((c) => c.id === selectedId)!;
  return (
    <form className={styles.panel} onSubmit={(e) => { e.preventDefault(); onStart(role, selectedId); }}>
      <h2>Karakterini seç</h2>
      <div className={styles.choice}>
        <div className={styles.card}>
          <div className={styles.stage}><Figure character={selected} isMoving /></div>
          <div className={styles.about} aria-live="polite">
            <strong>{ROLES.find((r) => r.index === role)!.name}</strong>
            <dl>
              {STATS.map(({ key, label }) => (
                <div key={key}><dt>{label}</dt><dd><span className="sr-only">5 üzerinden {selected[key]}</span><span className={styles.meter} aria-hidden>{[1, 2, 3, 4, 5].map((n) => <i key={n} data-on={n <= selected[key] || undefined} />)}</span></dd></div>
              ))}
            </dl>
            <p>{selected.trait}</p>
          </div>
        </div>
        <div ref={grid} className={styles.grid} role="radiogroup" aria-label="Karakterler">
          {CHARACTERS.map((c) => (
            <label key={c.id}>
              <input type="radio" name="character" value={c.id} checked={c.id === selectedId} onChange={() => setSelectedId(c.id)} />
              <Figure character={c} /><span className="sr-only">{c.look}</span>
            </label>
          ))}
        </div>
      </div>
      <div className={styles.actions}>
        <button type="button" className="button button-quiet" onClick={() => setRole(null)}>Geri</button>
        <button className={styles.start}>Dövüşe başla</button>
      </div>
    </form>
  );
}

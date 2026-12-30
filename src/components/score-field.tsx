"use client";

import { useRef, useState, type CSSProperties } from "react";
import { Field } from "./form";
import styles from "./score-field.module.css";

/** Bu sayıdan çok düğme satıra sığmaz; o zaman yalnızca sayı kutusu kalır. */
const MOST_BUTTONS = 11;

/** Puan tek basışla seçilir; ara değer (7,5 gibi) kutuya yazılır. Formla giden, kutudaki sayıdır. */
export function ScoreField({ name, title, label, hint, min, max, defaultValue, required }: { name: string; title: string; label: string; hint?: string; min: number; max: number; defaultValue?: number; required?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(defaultValue);
  const first = Math.ceil(min);
  const points = Array.from({ length: Math.max(0, Math.floor(max) - first + 1) }, (_, i) => first + i);
  function choose(point: number) {
    input.current!.value = String(point);
    input.current!.dispatchEvent(new Event("input", { bubbles: true }));
  }
  return (
    <div className={styles.score}>
      <Field ref={input} label={label} hint={hint} name={name} type="number" step="0.5" min={min} max={max} defaultValue={defaultValue} required={required}
        onInput={(e) => setValue(e.currentTarget.value === "" ? undefined : e.currentTarget.valueAsNumber)} />
      {points.length <= MOST_BUTTONS && (
        <div className={styles.points} style={{ "--count": points.length } as CSSProperties}>
          {points.map((p) => <button key={p} type="button" aria-label={`${p} puan: ${title}`} aria-pressed={value === p} data-filled={(value !== undefined && p <= value) || undefined} onClick={() => choose(p)}>{p}</button>)}
        </div>
      )}
    </div>
  );
}

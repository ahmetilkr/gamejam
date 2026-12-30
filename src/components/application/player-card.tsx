"use client";

import { useEffect, useRef, useState } from "react";
import { CHARACTERS } from "@/components/arcade/characters";
import { Figure } from "@/components/arcade/figure";
import { CATEGORY_LABELS } from "@/lib/labels";
import styles from "./application.module.css";

const CHARACTER_INPUT = "karakter";
const pickRandom = (inputs: HTMLInputElement[]) => {
  const others = inputs.filter((i) => !i.checked);
  others[Math.floor(Math.random() * others.length)].checked = true;
};

/** Karakter yalnızca kartta görünür: `form=""` alanı formdan ayırır, seçim gönderilmez ve kaydedilmez. */
export function CharacterPicker() {
  const grid = useRef<HTMLDivElement>(null);
  function shuffle() {
    pickRandom([...grid.current!.querySelectorAll("input")]);
    grid.current!.dispatchEvent(new Event("input", { bubbles: true }));
  }
  return (
    <fieldset className={styles.fields}>
      <legend>Karakterini seç</legend>
      <p className={styles.note}>Yalnızca kartında görünür, başvurunu etkilemez ve kaydedilmez.</p>
      <div ref={grid} className={styles.characters}>
        {CHARACTERS.map((c) => (
          <label key={c.id}><input type="radio" name={CHARACTER_INPUT} form="" value={c.id} /><Figure character={c} /><span className="sr-only">{c.look}</span></label>
        ))}
      </div>
      <div><button type="button" className="button button-quiet" onClick={shuffle}>Rastgele seç</button></div>
    </fieldset>
  );
}

type Summary = { name: string; role: string; department: string; grade: string; tools: string; character: string; filled: number; total: number };
const EMPTY: Summary = { name: "", role: "", department: "", grade: "", tools: "", character: "", filled: 0, total: 0 };

function summarize(form: HTMLFormElement, toolsField?: string): Summary {
  const text = (name: string) => {
    const field = form.elements.namedItem(name);
    if (field instanceof HTMLSelectElement) return field.value ? field.selectedOptions[0].text : "";
    return field && "value" in field ? String(field.value).trim() : "";
  };
  // Seçenekli alanlarda aynı adı taşıyan girdiler tek alan sayılır.
  const required = new Map<string, boolean>();
  for (const field of form.elements) {
    if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) || !field.required) continue;
    const isFilled = field instanceof HTMLInputElement && (field.type === "radio" || field.type === "checkbox") ? field.checked
      : field instanceof HTMLInputElement && field.type === "file" ? Boolean(field.files?.length) : field.value.trim() !== "";
    const key = field.name || field.dataset.name || field.id;
    required.set(key, isFilled || (required.get(key) ?? false));
  }
  return {
    name: text("fullName"), role: text("category"), department: text("departmentId"), grade: text("gradeYear"), tools: toolsField ? text(toolsField) : "",
    character: form.querySelector<HTMLInputElement>(`input[name="${CHARACTER_INPUT}"]:checked`)?.value ?? "", filled: [...required.values()].filter(Boolean).length, total: required.size,
  };
}

/** Form doldukça dolan kart. Kendi verisi yoktur; içinde durduğu formu okur. */
export function PlayerCard({ toolsField }: { toolsField?: string }) {
  const card = useRef<HTMLElement>(null);
  const [summary, setSummary] = useState(EMPTY);
  useEffect(() => {
    const form = card.current!.closest("form")!;
    const update = () => setSummary(summarize(form, toolsField));
    // Açılışta rastgele karakter gelir; hiçbir rolün varsayılan bir yüzü yoktur.
    const characters = [...form.querySelectorAll<HTMLInputElement>(`input[name="${CHARACTER_INPUT}"]`)];
    if (characters.length > 0 && !characters.some((c) => c.checked)) pickRandom(characters);
    const frame = requestAnimationFrame(update);
    form.addEventListener("input", update);
    form.addEventListener("change", update);
    return () => { cancelAnimationFrame(frame); form.removeEventListener("input", update); form.removeEventListener("change", update); };
  }, [toolsField]);
  const character = CHARACTERS.find((c) => c.id === summary.character);
  const facts = [["Bölüm", summary.department], ["Sınıf", summary.grade], ...(toolsField ? [["Araçlar", summary.tools]] : [])];
  return (
    <aside ref={card} className={styles.side} aria-label="Oyuncu kartın">
      <div className={styles.card} data-role={summary.role || undefined}>
        <div className={styles.stage}>{character && <Figure character={character} isMoving />}</div>
        <div className={styles.info}>
          <p className={styles.name}>{summary.name || "Adın"}</p>
          <p className={styles.role}>{summary.role ? CATEGORY_LABELS[summary.role as keyof typeof CATEGORY_LABELS] : "Rolünü seç"}</p>
          <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd data-empty={!value || undefined}>{value || "Henüz boş"}</dd></div>)}</dl>
          <div className={styles.progress}>
            <p>{summary.total > 0 && summary.filled === summary.total ? "Kartın hazır, gönderebilirsin" : `Zorunlu ${summary.total || "…"} alandan ${summary.filled} tanesi dolu`}</p>
            <div aria-hidden>{Array.from({ length: summary.total }, (_, i) => <i key={i} data-on={i < summary.filled || undefined} />)}</div>
          </div>
        </div>
      </div>
    </aside>
  );
}

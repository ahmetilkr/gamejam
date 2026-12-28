"use client";

import { useState } from "react";
import type { ThemeColors } from "@/db/schema/events";
import {
  contrastProblems, HERO_STYLES, HOME_SECTIONS, readableOn, THEME_FONTS, type HeroStyle, type HomeSection, type ThemeFont,
} from "@/modules/events/theme-options";

const COLOR_LABELS: Record<keyof ThemeColors, string> = { background: "Arka plan", surface: "Kutular", text: "Metin", accent: "Vurgu" };
type Section = { key: HomeSection; visible: boolean };

/** Renk, yazı tipi ve bölüm sırası; değişiklik kaydedilmeden önce yanda görünür. */
export function ThemeEditor(props: { colors: ThemeColors; font: ThemeFont; hero: HeroStyle; sections: Section[]; eventName: string }) {
  const [colors, setColors] = useState(props.colors);
  const [font, setFont] = useState(props.font);
  const [sections, setSections] = useState(props.sections);
  const problems = contrastProblems(colors);

  const move = (index: number, step: -1 | 1) => setSections((list) => {
    const next = [...list];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    return next;
  });

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="grid gap-6 self-start">
        <fieldset className="panel grid grid-cols-2 gap-5">
          <legend className="px-2 text-lg font-semibold">Renkler</legend>
          {(Object.keys(COLOR_LABELS) as (keyof ThemeColors)[]).map((key) => (
            <label key={key} className="grid gap-1.5 font-medium">{COLOR_LABELS[key]}
              <input type="color" name={key} value={colors[key]} className="h-11 w-full cursor-pointer rounded border border-rule"
                onChange={(e) => setColors({ ...colors, [key]: e.target.value })} />
            </label>
          ))}
          <div className="col-span-2 text-sm" role="status">
            {problems.length ? problems.map((p) => <p key={p} className="font-medium text-danger">{p}</p>) : <p className="text-muted">Renkler okunaklı.</p>}
          </div>
        </fieldset>
        <label className="grid gap-1.5 font-medium">Yazı tipi
          <select name="fontFamily" value={font} className="control" onChange={(e) => setFont(e.target.value as ThemeFont)}>
            {Object.entries(THEME_FONTS).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 font-medium">Üst bölüm
          <select name="hero" defaultValue={props.hero} className="control">
            {Object.entries(HERO_STYLES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <fieldset className="panel">
          <legend className="px-2 text-lg font-semibold">Ana sayfa düzeni</legend>
          <input type="hidden" name="sections" value={JSON.stringify(sections)} />
          <ol className="grid gap-1">
            {sections.map((section, index) => (
              <li key={section.key} className="flex items-center justify-between gap-2">
                <label className="flex min-h-11 items-center gap-3">
                  <input type="checkbox" checked={section.visible} className="size-5 accent-accent"
                    onChange={(e) => setSections(sections.map((s, i) => (i === index ? { ...s, visible: e.target.checked } : s)))} />
                  {HOME_SECTIONS[section.key]}
                </label>
                <span className="flex gap-1">
                  <button type="button" className="button button-quiet" disabled={index === 0} onClick={() => move(index, -1)}
                    aria-label={`${HOME_SECTIONS[section.key]} bölümünü yukarı taşı`}>↑</button>
                  <button type="button" className="button button-quiet" disabled={index === sections.length - 1} onClick={() => move(index, 1)}
                    aria-label={`${HOME_SECTIONS[section.key]} bölümünü aşağı taşı`}>↓</button>
                </span>
              </li>
            ))}
          </ol>
        </fieldset>
      </div>
      <figure className="self-start lg:sticky lg:top-6">
        <figcaption className="mb-2 font-medium">Ön izleme</figcaption>
        <div className="grid gap-4 rounded-lg border border-rule p-6" style={{ background: colors.background, color: colors.text, fontFamily: THEME_FONTS[font].css }}>
          <p className="text-3xl font-bold">{props.eventName}</p>
          <p>Oyununu üret, takımını kur, sahneye çık.</p>
          <span className="w-fit rounded px-4 py-2 font-semibold" style={{ background: colors.accent, color: readableOn(colors.accent) }}>Başvur</span>
          <div className="rounded p-4" style={{ background: colors.surface }}>
            {sections.filter((s) => s.visible).map((s) => <p key={s.key} style={{ color: colors.accent }}>{HOME_SECTIONS[s.key]}</p>)}
          </div>
        </div>
      </figure>
    </div>
  );
}

"use client";

import { useId, useState } from "react";

type Option = { id: string; label: string };
const LIMIT = 8;

/** Uzun listeden arayarak seçim. Seçilenler gizli alanlarla gönderilir. */
export function TagPicker({ label, name, options }: { label: string; name: string; options: Option[] }) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<Option[]>([]);
  const text = query.trim().toLocaleLowerCase("tr");
  const matches = text ? options.filter((o) => !chosen.includes(o) && o.label.toLocaleLowerCase("tr").includes(text)) : [];
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-medium">{label}</label>
      {chosen.map((c) => <input key={c.id} type="hidden" name={name} value={c.id} />)}
      <input id={id} type="search" className="control" placeholder="Ad yaz" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
      {text && <p role="status" className="text-sm text-muted">{matches.length ? matches.length > LIMIT ? `${matches.length} sonuç, ilk ${LIMIT} gösteriliyor` : `${matches.length} sonuç` : "Sonuç yok"}</p>}
      <div className="flex flex-wrap gap-2">
        {matches.slice(0, LIMIT).map((o) => <button key={o.id} type="button" className="button button-quiet" onClick={() => { setChosen([...chosen, o]); setQuery(""); }}>{o.label} ekle</button>)}
      </div>
      {chosen.length > 0 && <ul className="flex flex-wrap gap-2" aria-label="Seçilenler">{chosen.map((c) => <li key={c.id}><button type="button" className="button button-primary" onClick={() => setChosen(chosen.filter((x) => x !== c))} aria-label={`${c.label} seçimini kaldır`}>{c.label} ×</button></li>)}</ul>}
    </div>
  );
}

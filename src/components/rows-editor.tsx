"use client";

import { useState } from "react";

type Value = string | number | boolean | null;
export type Row = { id: string | null } & Record<string, Value>;
export type Column = {
  key: string; label: string; kind: "text" | "number" | "checkbox" | "select" | "lines";
  options?: { value: string; label: string }[]; width?: string;
  /** Yalnızca bu alan şu değerlerden birindeyken görünür. */
  onlyWhen?: { key: string; values: string[] };
  /** Kaydedilmiş satırda değiştirilemez. */
  fixedAfterSave?: boolean;
};
type EditableRow = Row & { _key: string };

/** Sıralı satır listesi düzenleyicisi. Satırlar gizli alanda JSON olarak gönderilir, sunucuda doğrulanır. */
export function RowsEditor({ name, rows: initial, columns, empty, addLabel, itemLabel, isOrdered = true, lockedIds = [], total }: {
  name: string; rows: Row[]; columns: Column[]; empty: Omit<Row, "id">; addLabel: string; itemLabel: string; isOrdered?: boolean;
  /** Silinemeyen satırlar. */
  lockedIds?: string[];
  /** Toplamı gösterilecek sayı sütunu ve olması gereken değer. */
  total?: { key: string; label: string; expected: number };
}) {
  const [rows, setRows] = useState<EditableRow[]>(() => initial.map((r) => ({ ...r, _key: r.id! }) as EditableRow));
  const [added, setAdded] = useState(0);
  const set = (index: number, key: string, value: Value) => setRows(rows.map((r, i) => (i === index ? { ...r, [key]: value } : r)));
  const move = (index: number, step: number) => {
    const next = [...rows];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    setRows(next);
  };
  const sum = total ? rows.reduce((acc, r) => acc + (Number(r[total.key]) || 0), 0) : 0;

  return (
    <div className="grid gap-3">
      <input type="hidden" name={name} value={JSON.stringify(rows.map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => key !== "_key"))))} />
      {rows.length === 0 && <p className="text-muted">Henüz {itemLabel} yok.</p>}
      <ol className="grid gap-3">
        {rows.map((row, index) => (
          <li key={row._key} className="grid gap-3 rounded-md border border-rule p-3 sm:flex sm:flex-wrap sm:items-end">
            {columns.filter((c) => !c.onlyWhen || c.onlyWhen.values.includes(String(row[c.onlyWhen.key]))).map((c) => {
              const label = `${index + 1}. ${itemLabel}: ${c.label}`;
              const isFixed = c.fixedAfterSave && row.id !== null;
              if (c.kind === "checkbox") {
                return (
                  <label key={c.key} className="flex min-h-11 items-center gap-2">
                    <input type="checkbox" aria-label={label} checked={Boolean(row[c.key])} className="size-5 accent-accent" onChange={(e) => set(index, c.key, e.target.checked)} />
                    {c.label}
                  </label>
                );
              }
              const shared = { "aria-label": label, className: "control", value: String(row[c.key] ?? ""), disabled: isFixed };
              return (
                <label key={c.key} className={`grid gap-1 text-sm ${c.width ?? "sm:w-28"}`}>
                  <span className="text-muted">{c.label}</span>
                  {c.kind === "select" ? (
                    <select {...shared} onChange={(e) => set(index, c.key, e.target.value)}>
                      {c.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  ) : c.kind === "lines" ? (
                    <textarea {...shared} rows={3} onChange={(e) => set(index, c.key, e.target.value)} />
                  ) : (
                    <input {...shared} type={c.kind} step="any" onChange={(e) => set(index, c.key, e.target.value)} />
                  )}
                </label>
              );
            })}
            <span className="flex gap-1 sm:ml-auto">
              {isOrdered && <>
                <button type="button" className="button button-quiet" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`${index + 1}. ${itemLabel} yukarı`}>↑</button>
                <button type="button" className="button button-quiet" disabled={index === rows.length - 1} onClick={() => move(index, 1)} aria-label={`${index + 1}. ${itemLabel} aşağı`}>↓</button>
              </>}
              {!lockedIds.includes(row.id ?? "") && (
                <button type="button" className="button button-quiet" onClick={() => setRows(rows.filter((_, i) => i !== index))} aria-label={`${index + 1}. ${itemLabel} satırını çıkar`}>Çıkar</button>
              )}
            </span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" className="button button-quiet" onClick={() => { setRows([...rows, { id: null, ...empty, _key: `yeni-${added}` } as EditableRow]); setAdded(added + 1); }}>{addLabel}</button>
        {total && rows.length > 0 && (
          <p role="status" className={sum === total.expected ? "text-muted" : "font-medium text-danger"}>{total.label}: {Math.round(sum * 100) / 100} / {total.expected}</p>
        )}
      </div>
    </div>
  );
}

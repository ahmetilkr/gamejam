"use client";

import { useId, useState } from "react";
import { useFieldError } from "./form";

/** Renk seçici ve kodu. Kod boşken renk verilmemiş sayılır; tarayıcının seçicisi tek başına boş olamaz. */
export function ColorField({ label, name, defaultValue = "" }: { label: string; name: string; defaultValue?: string }) {
  const id = useId();
  const [value, setValue] = useState(defaultValue);
  const error = useFieldError(name);
  const isColor = /^#[0-9a-f]{6}$/i.test(value);
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-medium">{label}</label>
      <div className="flex gap-2">
        <input type="color" aria-label={`${label} seçici`} value={isColor ? value : "#808080"} onChange={(e) => setValue(e.target.value)} className="h-11 w-14 shrink-0 cursor-pointer rounded-md border border-rule bg-surface p-1" />
        <input id={id} name={name} value={value} onChange={(e) => setValue(e.target.value)} placeholder="#1a2b3c" maxLength={7} autoComplete="off" className="control"
          aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} />
      </div>
      {error && <p id={`${id}-error`} className="text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}

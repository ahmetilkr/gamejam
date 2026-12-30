"use client";

import { useId } from "react";
import designerIcon from "@/components/arcade/images/dovuscu/rol-tasarimci.png";
import programmerIcon from "@/components/arcade/images/dovuscu/rol-programci.png";
import { useFieldError } from "@/components/form";
import { CATEGORY_LABELS } from "@/lib/labels";
import styles from "./application.module.css";

const ROLES = [
  { value: "programmer", icon: programmerIcon, text: "Oyunun mantığını ve hareketini yazarsın." },
  { value: "designer", icon: designerIcon, text: "Karakterleri, sahneleri ve arayüzü çizersin." },
] as const;

/** Başvurunun kategorisi. Kartlarda insan yoktur; rol bir cinsiyetle eşleşmesin. */
export function RoleField({ defaultValue }: { defaultValue?: string }) {
  const id = useId();
  const error = useFieldError("category");
  return (
    <fieldset className={styles.fields} role="radiogroup" aria-required aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} tabIndex={-1}>
      <legend>Rolünü seç</legend>
      <div className={styles.roles}>
        {ROLES.map(({ value, icon, text }) => (
          <label key={value}>
            <input type="radio" name="category" value={value} required defaultChecked={value === defaultValue} />
            <span className={styles.icon} style={{ backgroundImage: `url("${icon.src}")` }} aria-hidden />
            <span><strong>{CATEGORY_LABELS[value]}</strong> <small>{text}</small></span>
          </label>
        ))}
      </div>
      {error && <p id={`${id}-error`} className="text-sm font-medium text-danger">{error}</p>}
    </fieldset>
  );
}

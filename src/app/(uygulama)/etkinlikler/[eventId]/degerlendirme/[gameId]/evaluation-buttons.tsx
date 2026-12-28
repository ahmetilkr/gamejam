"use client";

import { useState } from "react";
import { SubmitButton } from "@/components/form";

/** Taslak her zaman kaydedilir; gönderme ikinci bir onay ister, çünkü sonrası kilitlenir. */
export function EvaluationButtons() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="intent" value={isSubmitting ? "submit" : "draft"} />
      {isSubmitting ? <>
        <span>Gönderince puanların kilitlenir.</span>
        <SubmitButton pendingText="Gönderiliyor…">Evet, gönder</SubmitButton>
        <button type="button" className="button button-quiet" autoFocus onClick={() => setIsSubmitting(false)}>Vazgeç</button>
      </> : <>
        <SubmitButton variant="quiet" pendingText="Kaydediliyor…">Taslağı kaydet</SubmitButton>
        <button type="button" className="button button-primary" onClick={() => setIsSubmitting(true)}>Değerlendirmeyi gönder</button>
      </>}
    </div>
  );
}

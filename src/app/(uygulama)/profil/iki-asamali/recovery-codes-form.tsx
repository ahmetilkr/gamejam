"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActionForm } from "@/components/form";
import type { ActionState } from "@/lib/action-state";

/** İşlem kurtarma kodu döndürürse formun yerine kodları gösterir; kodlar sayfa yenilenince kaybolur. */
export function RecoveryCodesForm({ action, children }: { action: (previous: ActionState, formData: FormData) => Promise<ActionState>; children: ReactNode }) {
  const router = useRouter();
  const [codes, setCodes] = useState<string[] | null>(null);
  const [copied, setCopied] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (codes) headingRef.current?.focus(); }, [codes]);

  if (!codes) {
    return (
      <ActionForm action={async (previous, formData) => {
        const result = await action(previous, formData);
        if (result.recoveryCodes) setCodes(result.recoveryCodes);
        return result;
      }}>{children}</ActionForm>
    );
  }
  return (
    <section className="panel" aria-labelledby="kurtarma-kodlari">
      <h2 id="kurtarma-kodlari" ref={headingRef} tabIndex={-1} className="text-xl font-semibold">Kurtarma kodlarını sakla</h2>
      <p className="mt-2">İki aşamalı giriş açık. Telefonunu kaybedersen bu kodlarla girersin. Her biri bir kez geçerli ve bu listeyi yeniden göremezsin.</p>
      <ul className="my-5 grid gap-x-8 gap-y-2 font-mono sm:grid-cols-2">{codes.map((code) => <li key={code}>{code}</li>)}</ul>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="button button-quiet" onClick={() => {
          navigator.clipboard.writeText(codes.join("\n")).then(() => setCopied("Kopyalandı."), () => setCopied("Kopyalanamadı. Kodları seçip kopyala."));
        }}>Kodları kopyala</button>
        <button type="button" className="button button-primary" onClick={() => { setCodes(null); router.refresh(); }}>Kodları sakladım</button>
        <span role="status">{copied}</span>
      </div>
    </section>
  );
}

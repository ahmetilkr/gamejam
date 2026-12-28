"use client";

import { useEffect, useState } from "react";

const EVENT = "gamejam:toast";
/** Başarı iletisi. İşlemden sonra form ekrandan kalksa bile görünür. */
export const showToast = (message: string) => window.dispatchEvent(new CustomEvent(EVENT, { detail: message }));

export function Toaster() {
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const show = (event: Event) => {
      clearTimeout(timer);
      setToast({ id: Date.now(), message: (event as CustomEvent<string>).detail });
      timer = setTimeout(() => setToast(null), 8000);
    };
    window.addEventListener(EVENT, show);
    return () => { clearTimeout(timer); window.removeEventListener(EVENT, show); };
  }, []);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center p-4">
      {toast && (
        <p key={toast.id} className="toast pointer-events-auto flex items-center gap-4">
          {toast.message}
          <button type="button" className="min-h-11 px-2 font-semibold underline" onClick={() => setToast(null)}>Kapat</button>
        </p>
      )}
    </div>
  );
}

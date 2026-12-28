"use client";

import { useEffect, useState } from "react";
import { createQrAction, type QrResult } from "./actions";

/** Kod süresi dolmadan yenilenir; ekran görüntüsü başkasına gönderilse de kısa sürede geçersiz kalır. */
export function QrScreen({ sessionId }: { sessionId: string }) {
  const [code, setCode] = useState<QrResult | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isActive = true;
    createQrAction(sessionId).catch((): QrResult => ({ error: "Bağlantı kesildi." })).then((result) => {
      if (!isActive) return;
      setCode(result);
      timer = setTimeout(() => setRound((r) => r + 1), "svg" in result ? result.validSeconds * 600 : 15_000);
    });
    return () => { isActive = false; clearTimeout(timer); };
  }, [sessionId, round]);
  if (!code) return <p role="status">Kod hazırlanıyor…</p>;
  if ("error" in code) return <p role="alert" className="notice notice-error">{code.error}</p>;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={code.svg} alt="Yoklama QR kodu" className="w-full max-w-lg bg-white" />
      <p className="mt-4 text-lg">Telefonunun kamerasıyla okut. Kod kendiliğinden yenilenir.</p>
    </>
  );
}

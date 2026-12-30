"use client";

import { useLinkStatus } from "next/link";

/** Sayfa gelene kadar basılan bağlantıda görünür; yavaş bağlantıda tıklamanın algılandığını gösterir. */
export function PendingMark() {
  const { pending } = useLinkStatus();
  return <span aria-hidden="true" className={`ml-2 size-2 rounded-full bg-accent ${pending ? "pending-mark" : "invisible"}`} />;
}

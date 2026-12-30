import { useRef, useState } from "react";

/** Listeden seçim; hiçbiri seçilmediyse ilki açıktır. Telefonda ayrıntı listenin üstündedir, seçince oraya kayar. */
export function useSelection<T extends { id: string }>(items: T[]) {
  const [id, setId] = useState<string | null>(null);
  const detail = useRef<HTMLDivElement>(null);
  const select = (next: string) => {
    setId(next);
    if (window.matchMedia("(max-width: 820px)").matches) detail.current!.scrollIntoView({ block: "start" });
  };
  return { selected: items.find((item) => item.id === id) ?? items[0], select, detail };
}

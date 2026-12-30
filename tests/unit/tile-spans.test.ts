import { expect, test } from "vitest";
import { tileSpans } from "@/components/event-home/tile-spans";

test("etkinlik sayfasındaki kutular her satırı doldurur", () => {
  expect(tileSpans([5, 7, 4, 4, 4, 4, 8, 4])).toEqual([5, 7, 4, 4, 4, 4, 8, 12]);
  // Takvim ve sponsorlar gizli
  expect(tileSpans([5, 4, 4, 8, 4])).toEqual([8, 4, 4, 8, 12]);
  expect(tileSpans([])).toEqual([]);
});

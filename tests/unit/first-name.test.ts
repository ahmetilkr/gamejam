import { expect, it } from "vitest";
import { firstName } from "@/lib/first-name";

it("selamlama yalnızca ilk adı kullanır, unvanı atlar", () => {
  expect(["Işık Katılımcı", "  Ayşe  Nur Demir", "Doç. Dr. Işıl Şöğüt", "Deniz", "A."].map(firstName)).toEqual(["Işık", "Ayşe", "Işıl", "Deniz", "A."]);
});

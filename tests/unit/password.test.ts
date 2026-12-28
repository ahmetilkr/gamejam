import { expect, it } from "vitest";
import { assertAcceptablePassword } from "@/modules/auth/password";

const accepts = (password: string) => {
  try { assertAcceptablePassword(password, "ayse.deneme@example.test"); return true; } catch { return false; }
};

it.each([
  ["on dört harfli", false], // 14 karakter
  ["mor kanepe yağmur", true],
  ["çok uzun ve boşluklu bir cümle", true],
  ["aaaaaaaaaaaaaaaaaaaa", false],
  ["password12345678", false],
  ["ayse.deneme12345", false],
  ["x".repeat(60) + "abcdefghij".repeat(7), false], // 130 karakter
])("%s -> %s", (password, expected) => expect(accepts(password)).toBe(expected));

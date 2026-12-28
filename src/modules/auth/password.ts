import { randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { AppError } from "@/lib/errors";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./config";

// OWASP Password Storage: Argon2id, en az 19 MiB bellek, 2 tur, 1 iş parçacığı.
// `algorithm: 2` Argon2id'dir; paketin `const enum`u isolatedModules ile kullanılamaz.
const ARGON2ID = { algorithm: 2, memoryCost: 19_456, timeCost: 2, parallelism: 1 };

export const hashPassword = (password: string) => hash(password, ARGON2ID);

let dummyHash: Promise<string> | undefined;

/** Hesap veya parola özeti yoksa da aynı işi yapar; süre hesabın varlığını belli etmez. */
export async function verifyPassword(passwordHash: string | null | undefined, password: string) {
  dummyHash ??= hashPassword(randomBytes(24).toString("base64url"));
  const fallback = await dummyHash;
  const matches = await verify(passwordHash ?? fallback, password);
  return matches && Boolean(passwordHash);
}

const COMMON_PARTS = ["password", "sifre", "şifre", "parola", "qwerty", "123456", "abcdef", "gamejam", "letmein"];

/** Uzunluk sınırları içinde olsa da kolay tahmin edilen şifreleri reddeder. */
export function assertAcceptablePassword(password: string, email: string) {
  if (password.length < PASSWORD_MIN_LENGTH) {
    throw new AppError("INVALID_INPUT", `Şifre en az ${PASSWORD_MIN_LENGTH} karakter olmalı.`);
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    throw new AppError("INVALID_INPUT", `Şifre en fazla ${PASSWORD_MAX_LENGTH} karakter olabilir.`);
  }
  const lowered = password.toLowerCase();
  const guessable = [...COMMON_PARTS, email.split("@")[0].toLowerCase()].filter((part) => part.length >= 4);
  // Bilinen parçalar çıkarılınca geriye az şey kalıyorsa şifre aslında kısadır.
  const remainder = guessable.reduce((rest, part) => rest.replaceAll(part, ""), lowered);
  if (new Set(lowered).size < 6 || remainder.length < 8) {
    throw new AppError("INVALID_INPUT", "Bu şifre kolay tahmin edilir. Birkaç ilgisiz kelimeden oluşan bir şifre dene.");
  }
}

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { Secret, TOTP } from "otpauth";

// RFC 6238 varsayılanları: SHA-1, 6 hane, 30 saniye. Doğrulama uygulamalarının hepsi yalnızca bunları güvenle okur.
const PERIOD_SECONDS = 30;
const totp = (secret: string, label = "") =>
  new TOTP({ issuer: "Game Jam Yönetim", label, algorithm: "SHA1", digits: 6, period: PERIOD_SECONDS, secret: Secret.fromBase32(secret) });

/** 160 bit rastgele anahtar (RFC 4226 önerisi), uygulamaya elle yazılabilen biçimde. */
export const createTotpSecret = () => new Secret({ size: 20 }).base32;
export const createTotpUri = (secret: string, email: string) => totp(secret, email).toString();

/** Kodun ait olduğu 30 saniyelik adım; kod yanlışsa `null`. Telefon saati için bir önceki ve sonraki adım da kabul edilir. */
export function matchTotpStep(secret: string, code: string, now = Date.now()) {
  const delta = totp(secret).validate({ token: code, timestamp: now, window: 1 });
  return delta === null ? null : Math.floor(now / 1000 / PERIOD_SECONDS) + delta;
}

const readKey = (key: string) => Buffer.from(key, "base64url");

/** AES-256-GCM. Kullanıcı kimliği imzaya girer; bir hesabın anahtarı başka hesabın satırına kopyalanırsa açılmaz. */
export function encryptSecret(secret: string, key: string, userId: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", readKey(key), iv).setAAD(Buffer.from(userId));
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), encrypted].map((part) => (typeof part === "string" ? part : part.toString("base64url"))).join(".");
}

export function decryptSecret(stored: string, key: string, userId: string) {
  const [version, iv, tag, encrypted] = stored.split(".");
  if (version !== "v1") throw new Error("Bilinmeyen anahtar biçimi");
  const decipher = createDecipheriv("aes-256-gcm", readKey(key), Buffer.from(iv, "base64url"), { authTagLength: 16 })
    .setAAD(Buffer.from(userId)).setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(encrypted, "base64url")), decipher.final()]).toString("utf8");
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
/** 80 bit rastgele, "ABCD-EFGH-IJKL-MNOP" biçiminde. */
export function createRecoveryCode() {
  const letters = [...randomBytes(16)].map((byte) => ALPHABET[byte % 32]).join("");
  return letters.match(/.{4}/g)!.join("-");
}
/** Boşluk, tire ve harf büyüklüğü önemsizdir. */
export const normalizeCode = (code: string) => code.replace(/[\s-]/g, "").toUpperCase();

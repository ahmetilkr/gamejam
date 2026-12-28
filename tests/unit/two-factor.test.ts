import { randomBytes } from "node:crypto";
import { Secret } from "otpauth";
import { describe, expect, it } from "vitest";
import { parseEnv } from "@/env";
import { createRecoveryCode, createTotpSecret, createTotpUri, decryptSecret, encryptSecret, matchTotpStep, normalizeCode } from "@/modules/auth/totp";
import { isReservedAddress, smtpOptions } from "@/modules/email/sender";

const key = randomBytes(32).toString("base64url");

describe("doğrulama kodu", () => {
  const rfcSecret = Secret.fromUTF8("12345678901234567890").base32;

  it.each([[59, "287082"], [1111111109, "081804"], [1111111111, "050471"], [1234567890, "005924"], [2000000000, "279037"], [20000000000, "353130"]])(
    "RFC 6238 örneğini tanır: %i", (seconds, code) => {
      expect(matchTotpStep(rfcSecret, code, seconds * 1000)).toBe(Math.floor(seconds / 30));
    });

  it("yalnızca bir önceki ve bir sonraki adımı kabul eder", () => {
    const at = (step: number) => matchTotpStep(rfcSecret, "005924", step * 30_000);
    const step = Math.floor(1234567890 / 30);
    expect([-2, -1, 0, 1, 2].map((d) => at(step + d))).toEqual([null, step, step, step, null]);
  });

  it("uygulamaların okuduğu adresi üretir", () => {
    const secret = createTotpSecret();
    const uri = new URL(createTotpUri(secret, "ada@example.test"));
    expect(uri.protocol).toBe("otpauth:");
    expect(uri.searchParams.get("secret")).toBe(secret);
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
  });
});

describe("anahtar şifreleme", () => {
  it("geri açılır, her seferinde farklıdır ve anahtarı içermez", () => {
    const secret = createTotpSecret();
    const [a, b] = [encryptSecret(secret, key, "kisi-1"), encryptSecret(secret, key, "kisi-1")];
    expect(decryptSecret(a, key, "kisi-1")).toBe(secret);
    expect(a).not.toBe(b);
    expect(a).not.toContain(secret);
  });

  it("başka kullanıcıda, başka anahtarla veya değiştirilince açılmaz", () => {
    const stored = encryptSecret(createTotpSecret(), key, "kisi-1");
    expect(() => decryptSecret(stored, key, "kisi-2")).toThrow();
    expect(() => decryptSecret(stored, randomBytes(32).toString("base64url"), "kisi-1")).toThrow();
    const parts = stored.split(".");
    parts[3] = (parts[3][0] === "A" ? "B" : "A") + parts[3].slice(1);
    expect(() => decryptSecret(parts.join("."), key, "kisi-1")).toThrow();
  });
});

it("kurtarma kodu elle yazılabilir ve tekrar etmez", () => {
  const codes = Array.from({ length: 200 }, createRecoveryCode);
  for (const code of codes) expect(code).toMatch(/^([A-Z2-7]{4}-){3}[A-Z2-7]{4}$/);
  expect(new Set(codes).size).toBe(200);
  expect(normalizeCode(` ${codes[0].toLowerCase().replaceAll("-", " ")} `)).toBe(codes[0].replaceAll("-", ""));
});

describe("e-posta sunucusu ayarı", () => {
  const base = { DATABASE_URL: "postgres://a:b@localhost/x", APP_URL: "http://localhost:3000", GAMES_SECRET: "x".repeat(32), TWO_FACTOR_KEY: key };
  it.each(["juri@example.test", "a@alt.example.test", "a@example.com", "a@mail.example.org", "a@x.invalid", "a@localhost", "A@EXAMPLE.TEST "])("örnek adresi tanır: %s", (address) => {
    expect(isReservedAddress(address)).toBe(true);
  });
  it.each(["a@gmail.com", "a@ogr.uni.edu.tr", "a@example.com.tr", "a@test.edu.tr", "a@myexample.com", "example.test@gmail.com"])("gerçek adresi engellemez: %s", (address) => {
    expect(isReservedAddress(address)).toBe(false);
  });

  it("Gmail'e yalnızca şifreli bağlanır, boşluklu yapıştırılan uygulama şifresini düzeltir", () => {
    const env = { ...parseEnv(base), SMTP_USER: "kisi@gmail.com" };
    expect(smtpOptions({ ...env, SMTP_PASSWORD: "abcd efgh ijkl mnop" })).toMatchObject({
      host: "smtp.gmail.com", port: 465, secure: true, auth: { user: "kisi@gmail.com", pass: "abcdefghijklmnop" },
    });
    expect(smtpOptions({ ...env, SMTP_PORT: 587, SMTP_PASSWORD: "iki kelime" })).toMatchObject({ secure: false, requireTLS: true, auth: { pass: "iki kelime" } });
    expect(smtpOptions({ ...env, SMTP_PASSWORD: "x" })).not.toHaveProperty("tls");
  });

  it("iki satır boşken açılır, yalnızca biri doluysa açılmaz; iletide değer görünmez", () => {
    const empty = { ...base, SMTP_HOST: "smtp.gmail.com", SMTP_PORT: "465", SMTP_USER: "", SMTP_PASSWORD: "" };
    expect(parseEnv(empty)).toMatchObject({ SMTP_USER: undefined, SMTP_PASSWORD: undefined });
    expect(() => parseEnv({ ...empty, SMTP_PASSWORD: "gizli" })).toThrow(/^(?!.*gizli).*SMTP_USER ve SMTP_PASSWORD/);
    expect(() => parseEnv({ ...empty, SMTP_USER: "a@gmail.com" })).toThrow(/SMTP_PASSWORD/);
    expect(() => parseEnv({ ...empty, SMTP_USER: "a@gmail.com", SMTP_PASSWORD: "x" })).not.toThrow();
  });
});

import { readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test, vi } from "vitest";
import { logUnexpectedError } from "@/lib/log-error";
import { createCommandScanner } from "@/modules/files/scanner";
import { contentSecurityPolicy } from "@/server/content-security-policy";
import { createRequestLimiter, kindOf } from "@/server/request-limit";

const sources = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f)).map((f) => ({ file: f.replaceAll("\\", "/"), text: readFileSync(path.join("src", f), "utf8") }));

describe("erişim kapıları", () => {
  test("dışa açılan her sunucu işlemi ortak kapıdan geçer; girişsiz olanlar bilinen listedir", () => {
    const open: string[] = [];
    for (const { file, text } of sources.filter((s) => /^"use server"/.test(s.text))) {
      for (const [, name, gate] of text.matchAll(/^export (?:const|async function|function) (\w+)(?:\s*=\s*(\w+))?/gm)) {
        // QR kodu form değil doğrudan değer döndürür; aynı denetimleri kendi içinde yapar.
        if (name === "createQrAction") { expect(text).toMatch(/assertSameOrigin\(\)[\s\S]*getActor\(\)[\s\S]*createQrCode\(getDb\(\), actor/); continue; }
        expect(["memberAction", "publicAction"], `${file} ${name}`).toContain(gate);
        if (gate === "publicAction") open.push(name);
      }
    }
    expect(open.sort()).toMatchInlineSnapshot(`
      [
        "closeApplicationAction",
        "forgotPasswordAction",
        "loginAction",
        "logoutAction",
        "openLinkAction",
        "requestLinkAction",
        "setPasswordAction",
        "signUpAction",
        "submitApplicationAction",
        "updateApplicationAction",
        "verifyCodeAction",
        "voteAction",
        "withdrawApplicationAction",
      ]
    `);
  });
  test("giriş isteyen klasördeki her sayfa yetkiyi kendisi denetler", () => {
    for (const { file, text } of sources.filter((s) => s.file.startsWith("app/(uygulama)/") && /\/(page|route)\.tsx?$/.test(s.file))) expect(text, file).toMatch(/requireActor|requireEventActor|requireActorWho|exportRoute|getActor|redirect\(/);
  });
  test("ham HTML, ham SQL ve istemciye açılan ortam değişkeni kullanılmaz", () => {
    for (const { file, text } of sources) expect(text, file).not.toMatch(/dangerouslySetInnerHTML|sql\.raw|NEXT_PUBLIC_|\beval\(|new Function\(/);
  });
});

test("içerik ilkesi satır içi betiğe izin vermez, çerçeveyi oyun sunucusuyla sınırlar", () => {
  const policy = contentSecurityPolicy({ nonce: "abc", gamesOrigin: "https://oyun.example.test", isDevelopment: false, isHttps: true });
  expect(policy).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic';");
  expect(policy).toContain("frame-src https://oyun.example.test;");
  expect(policy).not.toMatch(/script-src[^;]*unsafe/);
});

test("istek sınırı adres ve tür başına sayar, dakika dolunca sıfırlanır", () => {
  let now = 60_000 * 10;
  const limit = createRequestLimiter({ read: 3, write: 1, export: 1 }, () => now);
  expect([1, 2, 3].map(() => limit("read", "a"))).toEqual([null, null, null]);
  now += 20_000;
  expect(limit("read", "a")).toBe(40);
  expect(limit("read", "b")).toBeNull();
  expect(limit("write", "a")).toBeNull();
  now += 40_000;
  expect(limit("read", "a")).toBeNull();
  expect([kindOf("POST", "/x"), kindOf("GET", "/etkinlikler/1/raporlar/disa-aktar"), kindOf("GET", "/api/belgeler/1"), kindOf("GET", "/")]).toEqual(["write", "export", "export", "read"]);
});

test("zararlı bulunan, taranamayan ve programı olmayan dosya reddedilir", async () => {
  const run = (code: number) => createCommandScanner({ program: process.execPath, args: () => ["-e", `process.exit(${code})`], infectedCode: 2 })(path.join(tmpdir(), "yok"));
  await expect(run(0)).resolves.toBeUndefined();
  await expect(run(2)).rejects.toThrow(/zararlı içerik/);
  await expect(run(1)).rejects.toThrow(/taranamıyor/);
  await expect(createCommandScanner({ program: "olmayan-program", args: () => [], infectedCode: 2 })("x")).rejects.toThrow(/taranamıyor/);
});

test("beklenmeyen hata kaydına sorgu değeri ve ileti yazılmaz (24.14)", () => {
  const written = vi.spyOn(console, "error").mockImplementation(() => {});
  const cause = Object.assign(new Error("Key (email)=(ada@example.test) exists"), { code: "23505", constraint: "users_email", detail: "gizli-ozet" });
  logUnexpectedError("deneme", new Error("insert into users values ('gizli-ozet')", { cause }));
  const text = JSON.stringify(written.mock.calls);
  written.mockRestore();
  expect(text).toContain("23505");
  expect(text).not.toMatch(/ada@example|gizli-ozet|insert into/);
});

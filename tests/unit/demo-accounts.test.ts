import { parseEnv } from "node:util";
import { describe, expect, it } from "vitest";
import { appendMissingPasswords, DEMO_ACCOUNTS, passwordVariable, readDemoPasswords } from "../../scripts/demo-accounts.mjs";

const generated = () => parseEnv(appendMissingPasswords("", {}).text) as Record<string, string>;

describe("demo hesap şifreleri", () => {
  it("her hesaba kurala uyan ayrı bir şifre üretir", () => {
    const passwords = readDemoPasswords(generated());
    expect(passwords.size).toBe(DEMO_ACCOUNTS.length);
    expect(new Set(passwords.values()).size).toBe(DEMO_ACCOUNTS.length);
  });

  it("var olan satırları değiştirmez, yalnızca eksikleri ekler", () => {
    const before = "SMTP_USER=a\r\nDEMO_PASSWORD_JURI=kendi-yazdigim-deger";
    const { text, added } = appendMissingPasswords(before, parseEnv(before));
    expect(text.startsWith(`${before}\r\n`)).toBe(true);
    expect(added).toHaveLength(DEMO_ACCOUNTS.length - 1);
    expect(added).not.toContain("DEMO_PASSWORD_JURI");
    const again = appendMissingPasswords(text, parseEnv(text));
    expect(again).toEqual({ text, added: [] });
  });

  it("eksik satırı adıyla söyler", () => {
    const env = { ...generated(), [passwordVariable("juri")]: "" };
    expect(() => readDemoPasswords(env)).toThrow(/eksik veya boş: DEMO_PASSWORD_JURI\./);
  });

  it("aynı veya kısa şifreyi değerini göstermeden reddeder", () => {
    const env = generated();
    const same = env.DEMO_PASSWORD_JURI;
    const read = (changes: Record<string, string>) => {
      try { readDemoPasswords({ ...env, ...changes }); } catch (error) { return (error as Error).message; }
      return "";
    };
    const message = read({ DEMO_PASSWORD_KATILIMCI: same });
    expect(message).toContain("DEMO_PASSWORD_JURI ile DEMO_PASSWORD_KATILIMCI aynı");
    expect(message).not.toContain(same);
    expect(read({ DEMO_PASSWORD_JURI: "kisa" })).toMatch(/^DEMO_PASSWORD_JURI: Şifre en az 15/);
  });
});

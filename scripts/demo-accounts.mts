import { randomInt } from "node:crypto";
import type { eventRoles } from "../src/db/schema";
import { assertAcceptablePassword } from "../src/modules/auth/password";

type Role = (typeof eventRoles.$inferInsert)["role"];
type DemoAccount = { key: string; name: string; admin?: boolean; mustChange?: boolean; roles?: [event: 0 | 1, role: Role][] };

/** Giriş yapılabilen demo hesaplar. Arka plandaki `demo-aday-…` kişilerinin şifresi yoktur, onlarla giriş yapılamaz. */
export const DEMO_ACCOUNTS: DemoAccount[] = [
  { key: "yonetici", name: "Deniz Yönetici", admin: true },
  { key: "organizator", name: "Ekin Organizatör", roles: [[0, "organizer"]] },
  { key: "organizator2", name: "Umut Organizatör", roles: [[0, "organizer"], [1, "organizer"]] },
  { key: "egitmen", name: "Defne Eğitmen", roles: [[0, "instructor"], [1, "jury"]] },
  { key: "yardimci", name: "Kuzey Yardımcı", roles: [[0, "assistant_instructor"]] },
  { key: "juri", name: "Toprak Jüri", roles: [[0, "jury"]] },
  { key: "katilimci", name: "Işık Katılımcı", roles: [[0, "participant"]] },
  { key: "ilkgiris", name: "Yağmur İlkgiriş", mustChange: true, roles: [[0, "participant"]] },
];

export const demoEmail = (key: string) => `${key}@example.test`;
export const passwordVariable = (key: string) => `DEMO_PASSWORD_${key.toUpperCase()}`;

type Environment = Record<string, string | undefined>;

/** Her hesabın şifresini kendi satırından okur. Hata iletisinde yalnızca satır adı geçer, değer yazılmaz. */
export function readDemoPasswords(env: Environment) {
  const missing = DEMO_ACCOUNTS.map((a) => passwordVariable(a.key)).filter((name) => !env[name]);
  if (missing.length) {
    throw new Error(`.env dosyasında şu satırlar eksik veya boş: ${missing.join(", ")}. Kendin yaz ya da "npm run db:seed -- --sifre-uret" ile ürettir.`);
  }
  const ownerOf = new Map<string, string>();
  for (const { key } of DEMO_ACCOUNTS) {
    const name = passwordVariable(key);
    const password = env[name]!;
    const sameAs = ownerOf.get(password);
    if (sameAs) throw new Error(`${sameAs} ile ${name} aynı. Her demo hesabın şifresi farklı olmalı.`);
    ownerOf.set(password, name);
    try {
      assertAcceptablePassword(password, demoEmail(key));
    } catch (error) {
      throw new Error(`${name}: ${(error as Error).message}`);
    }
  }
  return new Map(DEMO_ACCOUNTS.map(({ key }) => [key, env[passwordVariable(key)]!]));
}

// Birbirine karışan karakterler (0/o, 1/l/i) yok; elle yazmak kolay olsun diye dörtlü gruplar.
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const generatePassword = () =>
  Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")).join("-");

/** Eksik satırları .env metninin sonuna ekler; var olan satırlara dokunmaz. */
export function appendMissingPasswords(envText: string, env: Environment) {
  const added = DEMO_ACCOUNTS.filter(({ key }) => !env[passwordVariable(key)]);
  if (!added.length) return { text: envText, added: [] };
  const eol = envText.includes("\r\n") ? "\r\n" : "\n";
  const lines = added.flatMap(({ key }) => [`# ${demoEmail(key)}`, `${passwordVariable(key)}=${generatePassword()}`]);
  const start = envText === "" || envText.endsWith("\n") ? envText : envText + eol;
  return { text: `${start}${["", "# Demo hesaplarin giris sifreleri; her hesabinki ayri.", ...lines].join(eol)}${eol}`, added: added.map(({ key }) => passwordVariable(key)) };
}

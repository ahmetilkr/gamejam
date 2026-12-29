import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "@/modules/auth/password";
import * as s from "@/db/schema";
import { openTestDatabase } from "../setup/test-database";

/** Her çalıştırma kendi hesaplarını açar; şifre rastgeledir ve yalnızca bu süreçte bilinir. */
export default async function setup() {
  const { db, close } = openTestDatabase();
  const run = randomUUID().slice(0, 8);
  const password = randomBytes(18).toString("base64url");
  const passwordHash = await hashPassword(password);
  // Her tarayıcının hesapları ayrıdır; aynı anda çalışırken birbirinin verisini değiştirmezler.
  for (const project of ["edge", "chrome", "firefox", "webkit", "zorunluluk"]) await db.insert(s.users).values([
    { email: `admin-${run}-${project}@example.test`, fullName: "Deneme Yönetici", isSystemAdmin: true, passwordHash },
    { email: `organizator-${run}-${project}@example.test`, fullName: "Deneme Organizatör", passwordHash },
    ...[["egitmen", "Deneme Eğitmen"], ["katilimci", "Ayşe Deneme"], ["katilimci2", "Barış Deneme"], ["tasarimci", "Ceren Deneme"], ["izleyici", "Deneme İzleyici"]]
      .map(([key, fullName]) => ({ email: `${key}-${run}-${project}@example.test`, fullName, passwordHash })),
    { email: `juri-${run}-${project}@example.test`, fullName: "Deneme Jüri", passwordHash },
  ]);
  // Yarıda kesilen çalıştırmadan kalan zorunluluk bütün girişleri durdururdu.
  await db.update(s.systemSettings).set({ requireStaffTwoFactor: false });
  await close();
  process.env.E2E_RUN = run;
  process.env.E2E_STORAGE = path.join(tmpdir(), "gamejam-e2e-storage");
  process.env.E2E_PASSWORD = password;
}

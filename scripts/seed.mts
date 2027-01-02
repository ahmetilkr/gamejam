import { readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { and, eq, inArray, sql } from "drizzle-orm";
import { createDatabase } from "../src/db/client";
import * as s from "../src/db/schema";
import { DEPARTMENTS } from "./departments";
import { defaultFormFields } from "../src/modules/applications/form-fields";
import { hashPassword } from "../src/modules/auth/password";
import { createLocalStorage } from "../src/modules/files/storage";
import { appendMissingPasswords, DEMO_ACCOUNTS, demoEmail, passwordVariable, readDemoPasswords } from "./demo-accounts.mjs";
import { createDemoEvents } from "./demo-events.mjs";

// Sentetik demo veri. Bu bilgisayardaki geliştirme veritabanında, `--canli` yazılırsa yayındaki gamejam_prod üzerinde çalışır.
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL tanımlı değil.");
const { hostname, pathname } = new URL(url);
const isLocalDev = process.env.NODE_ENV !== "production" && ["localhost", "127.0.0.1", "[::1]"].includes(hostname) && pathname.endsWith("_dev");
if (process.argv.includes("--canli") ? pathname !== "/gamejam_prod" : !isLocalDev) {
  throw new Error("Örnek veri yalnızca yerel ve adı _dev ile biten veritabanında çalışır; yayında --canli yazılır ve ad gamejam_prod olmalıdır.");
}

const option = process.argv.slice(2).find((arg) => arg !== "--canli");
if (option && !["--sifre-uret", "--yalnizca-sifreler"].includes(option)) throw new Error(`Bilinmeyen seçenek: ${option}`);

/** Eksik şifre satırlarını .env dosyasına ekler; veritabanına dokunmaz, değerleri ekrana yazmaz. */
if (option === "--sifre-uret") {
  const envText = readFileSync(".env", "utf8");
  const { text, added } = appendMissingPasswords(envText, parseEnv(envText));
  if (added.length) writeFileSync(".env", text);
  console.log(added.length ? `.env dosyasına eklendi: ${added.join(", ")}` : "Eksik satır yok, .env değişmedi.");
  process.exit(0);
}

const passwords = readDemoPasswords(process.env);
const accountList = DEMO_ACCOUNTS.map(({ key }) => `  ${demoEmail(key)}: ${passwordVariable(key)}`).join("\n");
const EVENTS = [
  { name: "Demo Bahar Jam", slug: "demo-bahar-jam", year: 2027, status: "published" as const },
  { name: "Demo Güz Jam", slug: "demo-guz-jam", year: 2027, status: "draft" as const },
];

const { db, close } = createDatabase(url);

/** Var olan demo hesapların yalnızca şifresini .env ile eşitler; başka hiçbir bilgi değişmez. */
async function updatePasswordsOnly() {
  await db.transaction(async (tx) => {
    for (const { key } of DEMO_ACCOUNTS) {
      const updated = await tx.update(s.users).set({ passwordHash: await hashPassword(passwords.get(key)!) })
        .where(sql`lower(${s.users.email}) = ${demoEmail(key)}`).returning({ id: s.users.id });
      if (updated.length !== 1) throw new Error(`${demoEmail(key)} bulunamadı; hiçbir şifre değişmedi. Önce "npm run db:seed" çalıştır.`);
    }
  });
  console.log(`Demo hesapların şifreleri .env ile eşitlendi:\n${accountList}`);
}

async function seed() {
  /** Demo hesapta denenen iki aşamalı giriş, sıfırlamada kapanır. */
  const demoUsers = db.select({ id: s.users.id }).from(s.users).where(inArray(s.users.email, DEMO_ACCOUNTS.map((p) => demoEmail(p.key))));
  await db.delete(s.recoveryCodes).where(inArray(s.recoveryCodes.userId, demoUsers));
  await db.delete(s.twoFactorCredentials).where(inArray(s.twoFactorCredentials.userId, demoUsers));
  await db.transaction(async (tx) => {
    const eventIds: string[] = [];
    for (const event of EVENTS) {
      const [{ id }] = await tx.insert(s.events).values(event)
        .onConflictDoUpdate({ target: s.events.slug, set: { name: event.name } }).returning({ id: s.events.id });
      eventIds.push(id);
      await tx.insert(s.eventSettings)
        .values({ eventId: id, attendanceThresholdPercent: 70, lateAttendancePercent: 50, invitationResponseHours: 72 }).onConflictDoNothing();
      await tx.insert(s.eventQuotas).values([
        { eventId: id, category: "programmer", capacity: 16 }, { eventId: id, category: "designer", capacity: 8 },
      ]).onConflictDoNothing();
      await tx.insert(s.formFields).values(defaultFormFields(id)).onConflictDoNothing();
    }
    for (const [faculty, names] of Object.entries(DEPARTMENTS)) {
      await tx.insert(s.faculties).values({ name: faculty }).onConflictDoNothing();
      const [{ id }] = await tx.select().from(s.faculties).where(eq(s.faculties.name, faculty));
      await tx.insert(s.departments).values(names.map((name) => ({ facultyId: id, name }))).onConflictDoNothing();
    }
    // Hiç tarihi yoksa ilk demo etkinliğin başvurusu bugünden 30 gün açık olur.
    if (!(await tx.$count(s.eventPhases, eq(s.eventPhases.eventId, eventIds[0])))) {
      await tx.insert(s.eventPhases).values({ eventId: eventIds[0], type: "application", startsAt: new Date(), endsAt: new Date(Date.now() + 30 * 86_400_000) });
    }
    for (const person of DEMO_ACCOUNTS) {
      const email = demoEmail(person.key);
      const values = {
        fullName: person.name, passwordHash: await hashPassword(passwords.get(person.key)!), status: "active" as const,
        isSystemAdmin: person.admin ?? false, mustChangePassword: person.mustChange ?? false,
      };
      const [existing] = await tx.update(s.users).set(values).where(sql`lower(${s.users.email}) = ${email}`).returning({ id: s.users.id });
      const userId = existing?.id ?? (await tx.insert(s.users).values({ email, ...values }).returning({ id: s.users.id }))[0].id;
      for (const [index, role] of person.roles ?? []) {
        const eventId = eventIds[index];
        await tx.insert(s.eventRoles).values({ userId, eventId, role }).onConflictDoUpdate({
          target: [s.eventRoles.userId, s.eventRoles.eventId, s.eventRoles.role], set: { revokedAt: null },
        });
        const isParticipant = and(eq(s.participants.userId, userId), eq(s.participants.eventId, eventId));
        if (role === "participant" && !(await tx.$count(s.participants, isParticipant))) {
          await tx.insert(s.participants).values({ userId, eventId, category: "programmer" });
        }
      }
    }
  });
  const idOf = async (key: string) => (await db.select({ id: s.users.id }).from(s.users).where(eq(s.users.email, demoEmail(key))))[0].id;
  await createDemoEvents(db, createLocalStorage(process.env.STORAGE_DIR ?? "./storage"), {
    admin: await idOf("yonetici"), organizer: await idOf("organizator"), organizer2: await idOf("organizator2"), instructor: await idOf("egitmen"), assistant: await idOf("yardimci"), jury: await idOf("juri"), participant: await idOf("katilimci"),
  }, (await db.select({ id: s.departments.id }).from(s.departments).orderBy(s.departments.name)).map((d) => d.id));
  console.log(`Demo hesaplar hazır (şifreler .env içinde):\n${accountList}`);
}

try {
  await (option === "--yalnizca-sifreler" ? updatePasswordsOnly() : seed());
} finally {
  await close();
}

import { randomBytes } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { and, eq, inArray, sql } from "drizzle-orm";
import { createDatabase } from "../src/db/client";
import * as s from "../src/db/schema";
import { DEPARTMENTS } from "./departments";
import { defaultFormFields } from "../src/modules/applications/form-fields";
import { hashPassword } from "../src/modules/auth/password";
import { createLocalStorage } from "../src/modules/files/storage";
import { createDemoEvents } from "./demo-events.mjs";

// Sentetik demo veri. Yalnızca bu bilgisayardaki geliştirme veritabanında çalışır.
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL tanımlı değil.");
const { hostname, pathname } = new URL(url);
if (process.env.NODE_ENV === "production" || !["localhost", "127.0.0.1", "[::1]"].includes(hostname) || !pathname.endsWith("_dev")) {
  throw new Error("Örnek veri yalnızca yerel ve adı _dev ile biten veritabanında çalışır.");
}

/** Şifre ekrana yazılmaz; yoksa üretilip .env dosyasının sonuna eklenir. */
function demoPassword() {
  if (process.env.DEMO_PASSWORD) return process.env.DEMO_PASSWORD;
  const password = randomBytes(18).toString("base64url");
  const newline = readFileSync(".env", "utf8").endsWith("\n") ? "" : "\n";
  appendFileSync(".env", `${newline}DEMO_PASSWORD=${password}\n`);
  console.log("DEMO_PASSWORD üretildi ve .env dosyasına eklendi.");
  return password;
}

type Role = (typeof s.eventRoles.$inferInsert)["role"];
const DEMO: { key: string; name: string; admin?: boolean; mustChange?: boolean; roles?: [event: 0 | 1, role: Role][] }[] = [
  { key: "yonetici", name: "Deniz Yönetici", admin: true },
  { key: "organizator", name: "Ekin Organizatör", roles: [[0, "organizer"]] },
  { key: "organizator2", name: "Umut Organizatör", roles: [[0, "organizer"], [1, "organizer"]] },
  { key: "egitmen", name: "Defne Eğitmen", roles: [[0, "instructor"], [1, "jury"]] },
  { key: "yardimci", name: "Kuzey Yardımcı", roles: [[0, "assistant_instructor"]] },
  { key: "juri", name: "Toprak Jüri", roles: [[0, "jury"]] },
  { key: "katilimci", name: "Işık Katılımcı", roles: [[0, "participant"]] },
  { key: "ilkgiris", name: "Yağmur İlkgiriş", mustChange: true, roles: [[0, "participant"]] },
];
const EVENTS = [
  { name: "Demo Bahar Jam", slug: "demo-bahar-jam", year: 2027, status: "published" as const },
  { name: "Demo Güz Jam", slug: "demo-guz-jam", year: 2027, status: "draft" as const },
];

const { db, close } = createDatabase(url);
try {
  const passwordHash = await hashPassword(demoPassword());
  /** Demo hesapta denenen iki aşamalı giriş, sıfırlamada kapanır. */
  const demoUsers = db.select({ id: s.users.id }).from(s.users).where(inArray(s.users.email, DEMO.map((p) => `${p.key}@example.test`)));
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
    for (const person of DEMO) {
      const email = `${person.key}@example.test`;
      const values = {
        fullName: person.name, passwordHash, status: "active" as const,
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
  const idOf = async (key: string) => (await db.select({ id: s.users.id }).from(s.users).where(eq(s.users.email, `${key}@example.test`)))[0].id;
  await createDemoEvents(db, createLocalStorage(process.env.STORAGE_DIR ?? "./storage"), {
    admin: await idOf("yonetici"), organizer: await idOf("organizator"), organizer2: await idOf("organizator2"), instructor: await idOf("egitmen"), assistant: await idOf("yardimci"), jury: await idOf("juri"), participant: await idOf("katilimci"),
  }, (await db.select({ id: s.departments.id }).from(s.departments).orderBy(s.departments.name)).map((d) => d.id));
  console.log(`Demo hesaplar hazır (şifre: .env içindeki DEMO_PASSWORD):\n${DEMO.map((p) => `  ${p.key}@example.test`).join("\n")}`);
} finally {
  await close();
}

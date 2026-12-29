import { randomBytes, randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import * as s from "@/db/schema";
import type { EventRole } from "@/modules/auth/authorization";
import { logIn } from "@/modules/auth/login";
import { hashPassword } from "@/modules/auth/password";
import { createSession, resolveActor } from "@/modules/auth/sessions";
import { createUser } from "./fixtures";

export const APP_URL = "http://localhost:3000";
export const randomPassword = () => randomBytes(18).toString("base64url");
/** Her test ayrı adresten gelir; IP sınırı testleri birbirini etkilemez. */
export const client = () => ({ ip: `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`, userAgent: "vitest" });

export async function createAccount(
  db: Database,
  options: Partial<Pick<typeof s.users.$inferInsert, "isSystemAdmin" | "mustChangePassword" | "status">> = {},
) {
  const password = randomPassword();
  const { id } = await createUser(db);
  const [user] = await db.update(s.users).set({ ...options, passwordHash: await hashPassword(password) })
    .where(eq(s.users.id, id)).returning();
  return { user, password };
}

/** İki aşamalı girişi kapalı hesap için; kod istenirse test başarısız olur. */
export async function logInWithPassword(...args: Parameters<typeof logIn>) {
  const result = await logIn(...args);
  if (result.step !== "done") throw new Error("Kod istendi");
  return result;
}

export async function openSession(db: Database, userId: string) {
  const token = await db.transaction((tx) => createSession(tx, userId, client()));
  const actor = await resolveActor(db, token);
  if (!actor) throw new Error("Oturum açılamadı");
  return { token, actor };
}

export async function actorWithRole(db: Database, eventId: string, role: EventRole) {
  const { user } = await createAccount(db);
  await db.insert(s.eventRoles).values({ userId: user.id, eventId, role });
  return { user, ...(await openSession(db, user.id)) };
}

export async function lastEmail(db: Database, recipient: string, subject: string) {
  const rows = await db.select().from(s.emailOutbox).where(eq(s.emailOutbox.recipient, recipient));
  return rows.filter((row) => row.subject === subject).sort((a, b) => +b.createdAt - +a.createdAt)[0];
}

export async function tokenFromEmail(db: Database, recipient: string, subject: string) {
  const token = /token=([\w-]+)/.exec((await lastEmail(db, recipient, subject)).body)?.[1];
  if (!token) throw new Error("E-postada bağlantı yok");
  return token;
}

export const roleActor = async (db: Database, eventId: string, role: EventRole) => (await actorWithRole(db, eventId, role)).actor;

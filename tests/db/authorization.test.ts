import { and, eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import { can, type Permission } from "@/modules/auth/authorization";
import { resolveActor } from "@/modules/auth/sessions";
import { getEventTeam, grantEventRole, listAccessibleEvents, revokeEventRole } from "@/modules/events/team-roles";
import { createUser, listUsers, resendActivation, setUserStatus } from "@/modules/users/administration";
import { getOwnProfile, updateOwnProfile } from "@/modules/users/profile";
import { setPasswordWithLink } from "@/modules/auth/account-links";
import { APP_URL, actorWithRole, createAccount, openSession, randomPassword, tokenFromEmail } from "../setup/auth-fixtures";
import { createEvent } from "../setup/fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
afterAll(close);

const FORBIDDEN = { code: "FORBIDDEN" };
const admin = async () => openSession(db, (await createAccount(db, { isSystemAdmin: true })).user.id);
const roleRecord = async (eventId: string, userId: string) =>
  (await db.select().from(s.eventRoles).where(and(eq(s.eventRoles.eventId, eventId), eq(s.eventRoles.userId, userId))))[0];

describe("varsayılan ret", () => {
  it("oturumsuz kişiye, tanımsız yetkiye ve şifre değişimi bekleyene izin vermez", async () => {
    const { actor } = await admin();
    expect(can(null, "users.manage")).toBe(false);
    expect(can(actor, "tanimsiz.yetki" as Permission as "users.manage")).toBe(false);
    expect(can(actor, "toString" as Permission as "users.manage")).toBe(false);
    expect(can({ ...actor, mustChangePassword: true }, "users.manage")).toBe(false);
    expect(can(actor, "users.manage")).toBe(true);
  });
});

describe("etkinlik bazlı yetki (22.7, 26.07)", () => {
  it("organizatör yalnızca kendi etkinliğinin ekibini görür ve değiştirir", async () => {
    const [own, other] = [await createEvent(db), await createEvent(db)];
    const organizer = await actorWithRole(db, own.id, "organizer");
    const outsider = await actorWithRole(db, other.id, "jury");
    const target = await createAccount(db);
    const { actor } = organizer;

    expect((await listAccessibleEvents(db, actor)).map((e) => e.id)).toEqual([own.id]);
    await expect(getEventTeam(db, actor, other.id)).rejects.toMatchObject(FORBIDDEN);
    await expect(grantEventRole(db, actor, { eventId: other.id, email: target.user.email, role: "jury" })).rejects.toMatchObject(FORBIDDEN);

    // Başka etkinliğin rol kaydı, kendi etkinliğinin adresi üzerinden de kaldırılamaz.
    const foreign = await roleRecord(other.id, outsider.user.id);
    await expect(revokeEventRole(db, actor, { eventId: other.id, eventRoleId: foreign.id })).rejects.toMatchObject(FORBIDDEN);
    await expect(revokeEventRole(db, actor, { eventId: own.id, eventRoleId: foreign.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await roleRecord(other.id, outsider.user.id)).revokedAt).toBeNull();
  });

  it("organizatör kendi düzeyinde yetki dağıtamaz ve diğer organizatörü kaldıramaz", async () => {
    const event = await createEvent(db);
    const [a, b, target] = [await actorWithRole(db, event.id, "organizer"), await actorWithRole(db, event.id, "organizer"), await createAccount(db)];
    const grant = (role: "organizer" | "participant" | "instructor") =>
      grantEventRole(db, a.actor, { eventId: event.id, email: target.user.email, role });
    await expect(grant("organizer")).rejects.toMatchObject(FORBIDDEN);
    await expect(grant("participant")).rejects.toMatchObject(FORBIDDEN);
    await expect(revokeEventRole(db, a.actor, { eventId: event.id, eventRoleId: (await roleRecord(event.id, b.user.id)).id }))
      .rejects.toMatchObject(FORBIDDEN);
    await grant("instructor");
    await expect(grant("instructor")).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it.each(["instructor", "assistant_instructor", "jury", "participant"] as const)("%s ekip kaydına erişemez", async (role) => {
    const event = await createEvent(db);
    const { actor } = await actorWithRole(db, event.id, role);
    expect((await listAccessibleEvents(db, actor)).map((e) => e.id)).toEqual([event.id]);
    await expect(getEventTeam(db, actor, event.id)).rejects.toMatchObject(FORBIDDEN);
  });

  it("yönetici birden çok organizatör atar, bir kişiye birden çok rol verir", async () => {
    const event = await createEvent(db);
    const { actor } = await admin();
    const [a, b] = [await createAccount(db), await createAccount(db)];
    for (const [email, role] of [[a.user.email, "organizer"], [b.user.email, "organizer"], [a.user.email, "jury"]] as const) {
      await grantEventRole(db, actor, { eventId: event.id, email, role });
    }
    const { members } = await getEventTeam(db, actor, event.id);
    expect(members.filter((m) => m.role === "organizer")).toHaveLength(2);
    expect((await openSession(db, a.user.id)).actor.roles).toHaveLength(2);
  });

  it("iptal edilen rol açık oturumda da hemen etkisizdir, yeniden verilebilir", async () => {
    const event = await createEvent(db);
    const { actor: adminActor } = await admin();
    const organizer = await actorWithRole(db, event.id, "organizer");
    const record = await roleRecord(event.id, organizer.user.id);
    await revokeEventRole(db, adminActor, { eventId: event.id, eventRoleId: record.id });
    const after = await resolveActor(db, organizer.token);
    expect(after?.roles).toEqual([]);
    await expect(getEventTeam(db, after!, event.id)).rejects.toMatchObject(FORBIDDEN);
    await grantEventRole(db, adminActor, { eventId: event.id, email: organizer.user.email, role: "organizer" });
    expect((await resolveActor(db, organizer.token))?.roles).toHaveLength(1);
    const logs = await db.select().from(s.auditLogs).where(eq(s.auditLogs.targetId, record.id));
    expect(logs.map((l) => l.action).sort()).toEqual(["event_role.granted", "event_role.revoked"]);
  });
});

describe("kullanıcı yönetimi", () => {
  it("yönetici olmayan hiçbir işlemi yapamaz", async () => {
    const event = await createEvent(db);
    const { actor, user } = await actorWithRole(db, event.id, "organizer");
    await expect(listUsers(db, actor, { search: "", page: 1 })).rejects.toMatchObject(FORBIDDEN);
    await expect(setUserStatus(db, actor, user.id, "inactive")).rejects.toMatchObject(FORBIDDEN);
    await expect(createUser(db, actor, { fullName: "X", email: "x@example.test" }, APP_URL)).rejects.toMatchObject(FORBIDDEN);
    await expect(resendActivation(db, actor, user.id, APP_URL)).rejects.toMatchObject(FORBIDDEN);
  });

  it("pasifleştirme açık oturumu keser, yeniden etkinleştirme onu geri açmaz", async () => {
    const { actor } = await admin();
    const { user } = await createAccount(db);
    const { token } = await openSession(db, user.id);
    await setUserStatus(db, actor, user.id, "inactive");
    expect(await resolveActor(db, token)).toBeNull();
    await setUserStatus(db, actor, user.id, "active");
    expect(await resolveActor(db, token)).toBeNull();
  });

  it("yeni hesap bağlantıyla etkinleşir; aynı e-posta ikinci kez açılamaz", async () => {
    const { actor } = await admin();
    const email = `yeni-${randomPassword().toLowerCase()}@example.test`;
    await createUser(db, actor, { fullName: "Yeni Kişi", email }, APP_URL);
    await expect(createUser(db, actor, { fullName: "Kopya", email: email.toUpperCase() }, APP_URL)).rejects.toMatchObject({ code: "CONFLICT" });
    await setPasswordWithLink(db, { token: await tokenFromEmail(db, email, "Hesabını etkinleştir"), password: randomPassword() });
    const [user] = await db.select().from(s.users).where(eq(s.users.email, email));
    await expect(resendActivation(db, actor, user.id, APP_URL)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("arama Türkçe harfleri eşler, joker karakteri düz metin sayar ve sayfalar", async () => {
    const { actor } = await admin();
    const mark = randomPassword().replace(/[^a-z]/gi, "").toLowerCase();
    await db.insert(s.users).values(Array.from({ length: 23 }, (_, i) => ({
      fullName: `İLKER Işık ${mark}`, email: `arama-${mark}-${i}@example.test`,
    })));
    const first = await listUsers(db, actor, { search: `ilker ışık ${mark}`, page: 1 });
    expect([first.rows.length, first.total, first.pageCount]).toEqual([20, 23, 2]);
    const last = await listUsers(db, actor, { search: `ILKER isik ${mark}`, page: 99 });
    expect([last.rows.length, last.page]).toEqual([3, 2]);
    expect((await listUsers(db, actor, { search: `%${mark}%`, page: 1 })).total).toBe(0);
  });

  it("profil işlemleri yalnızca oturumdaki kişiyi etkiler", async () => {
    const [a, b] = [await createAccount(db), await createAccount(db)];
    const { actor } = await openSession(db, a.user.id);
    await updateOwnProfile(db, actor, { fullName: "Yeni Ad", phone: null });
    expect((await getOwnProfile(db, actor)).fullName).toBe("Yeni Ad");
    const [other] = await db.select().from(s.users).where(eq(s.users.id, b.user.id));
    expect(other.fullName).toBe(b.user.fullName);
  });
});

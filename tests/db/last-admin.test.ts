import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";
import * as s from "@/db/schema";
import { setUserStatus } from "@/modules/users/administration";
import { createAccount, openSession } from "../setup/auth-fixtures";
import { openTestDatabase } from "../setup/test-database";

// "Son yönetici" bütün tabloya bakan bir kural olduğu için bu dosya ayrı ve sırayla çalışır (vitest.config.mts).
const { db, close } = openTestDatabase();
afterAll(close);
beforeEach(() => db.update(s.users).set({ isSystemAdmin: false }));

const activeAdmins = () => db.$count(s.users, eq(s.users.isSystemAdmin, true));
const newAdmin = async () => openSession(db, (await createAccount(db, { isSystemAdmin: true })).user.id);

it("son etkin yönetici kendini pasifleştiremez", async () => {
  const { actor } = await newAdmin();
  await expect(setUserStatus(db, actor, actor.userId, "inactive")).rejects.toMatchObject({ code: "LAST_ADMIN" });
});

it("iki yönetici birbirini aynı anda pasifleştirirse biri kalır", async () => {
  const [a, b] = [await newAdmin(), await newAdmin()];
  const results = await Promise.allSettled([
    setUserStatus(db, a.actor, b.actor.userId, "inactive"),
    setUserStatus(db, b.actor, a.actor.userId, "inactive"),
  ]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const active = await db.select().from(s.users).where(eq(s.users.isSystemAdmin, true));
  expect(await activeAdmins()).toBe(2);
  expect(active.filter((u) => u.status === "active")).toHaveLength(1);
});

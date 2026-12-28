import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import { releaseSeat, reserveSeat } from "@/modules/admissions/seats";
import { CHECK, createEvent, violates } from "../setup/fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
afterAll(close);

async function eventWithCapacity(capacity: number) {
  const event = await createEvent(db);
  await db.insert(s.eventQuotas).values({ eventId: event.id, category: "designer", capacity });
  return event.id;
}
const filled = async (eventId: string) =>
  (await db.select().from(s.eventQuotas).where(eq(s.eventQuotas.eventId, eventId)))[0].filled;

describe("son kontenjan (26.02)", () => {
  it("iki eş zamanlı işlemden yalnızca biri yeri alır", async () => {
    const eventId = await eventWithCapacity(1);
    let commitFirst!: () => void;
    const firstMayCommit = new Promise<void>((resolve) => { commitFirst = resolve; });
    let firstHasSeat!: () => void;
    const firstReserved = new Promise<void>((resolve) => { firstHasSeat = resolve; });

    const first = db.transaction(async (tx) => {
      await reserveSeat(tx, eventId, "designer");
      firstHasSeat();
      await firstMayCommit;
    });
    await firstReserved;

    let secondPid = 0;
    const second = db.transaction(async (tx) => {
      secondPid = (await tx.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`)).rows[0].pid;
      await reserveSeat(tx, eventId, "designer");
    });
    const secondOutcome = expect(second).rejects.toMatchObject({ code: "QUOTA_FULL" });

    // İkinci işlem gerçekten kilitte bekliyorken birinci tamamlanır.
    try {
      await expect.poll(async () => (await db.execute(
        sql`select 1 from pg_stat_activity where pid = ${secondPid} and wait_event_type = 'Lock'`,
      )).rowCount, { timeout: 4000 }).toBe(1);
    } finally {
      commitFirst();
    }

    await expect(first).resolves.toBeUndefined();
    await secondOutcome;
    expect(await filled(eventId)).toBe(1);
  });

  it("yoğun istekte kapasite aşılmaz", async () => {
    const eventId = await eventWithCapacity(3);
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () => db.transaction((tx) => reserveSeat(tx, eventId, "designer"))),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    expect(await filled(eventId)).toBe(3);
  });

  it("boşalan yer yeniden alınabilir", async () => {
    const eventId = await eventWithCapacity(1);
    await db.transaction((tx) => reserveSeat(tx, eventId, "designer"));
    await db.transaction((tx) => releaseSeat(tx, eventId, "designer"));
    await db.transaction((tx) => reserveSeat(tx, eventId, "designer"));
    expect(await filled(eventId)).toBe(1);
  });

  it("kod atlansa da veritabanı kapasite aşımını reddeder", async () => {
    const eventId = await eventWithCapacity(1);
    await expect(db.update(s.eventQuotas).set({ filled: 2 }).where(eq(s.eventQuotas.eventId, eventId)))
      .rejects.toMatchObject(violates(CHECK, "event_quotas_filled_within_capacity"));
  });
});

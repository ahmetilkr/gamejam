import { eq } from "drizzle-orm";
import { afterAll, expect, test } from "vitest";
import * as s from "@/db/schema";
import { adjustEarning, advanceEarning, approveMinutes, getPayroll, reportMinutes, savePayRate } from "@/modules/payroll/payroll";
import { adminActor, hours } from "../setup/application-fixtures";
import { roleActor } from "../setup/auth-fixtures";
import { camp, participantActor, sessionAt } from "../setup/camp-fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
afterAll(close);

async function setup() {
  const admin = await adminActor(db);
  const c = await camp(db, admin);
  const organizer = await roleActor(db, c.event.id, "organizer");
  const session = await sessionAt(db, c.training, -3);
  const rate = (over: Partial<Parameters<typeof savePayRate>[3]>) => savePayRate(db, organizer, c.event.id, {
    userId: c.instructor.userId, role: "instructor", trainingId: null, unit: "hour", unitRate: "300", validFrom: hours(-1000), ...over,
  });
  const own = async () => (await getPayroll(db, c.instructor, c.event.id)).entries;
  return { ...c, admin, organizer, session, rate, own };
}

test("onaylanan süre tarifeyle çarpılır; yeni tarife eski hakedişi değiştirmez", async () => {
  const { event, instructor, assistant, organizer, session, rate, own, training } = await setup();
  await rate({});
  await rate({ userId: assistant.userId, role: "assistant_instructor", unitRate: "150" });
  await reportMinutes(db, instructor, session.id, 100);
  await approveMinutes(db, organizer, { sessionId: session.id, userId: instructor.userId, minutes: 90 });
  await approveMinutes(db, organizer, { sessionId: session.id, userId: assistant.userId, minutes: 120 });
  expect((await own())[0]).toMatchObject({ amount: "450.00", minutes: 90, status: "pending" });
  await rate({ unitRate: "999" }); // aynı tarihli tarife düzeltilir
  await rate({ unitRate: "800", validFrom: hours(-1) });
  expect((await own())[0].amount).toBe("450.00");
  // Eğitime özel tarife genel olandan önce gelir; oturumdan sonra başlayan tarife sayılmaz.
  await rate({ trainingId: training.id, unitRate: "500" });
  const next = await sessionAt(db, training, -4, 60);
  await approveMinutes(db, organizer, { sessionId: next.id, userId: instructor.userId, minutes: 60 });
  expect((await own()).find((e) => e.sessionId === next.id)!.amount).toBe("500.00");
  const report = await getPayroll(db, organizer, event.id);
  expect(report.totalCost).toBe(1250);
  expect(report.totals.find((t) => t.userId === instructor.userId)).toMatchObject({ minutes: 150, amount: 950 });
});

test("durum sırayla ilerler, düzeltme gerekçesiyle ayrı kayıt olur ve silinemez", async () => {
  const { instructor, organizer, session, rate, own } = await setup();
  await rate({});
  await approveMinutes(db, organizer, { sessionId: session.id, userId: instructor.userId, minutes: 120 });
  await expect(approveMinutes(db, organizer, { sessionId: session.id, userId: instructor.userId, minutes: 10 })).rejects.toMatchObject({ code: "CONFLICT" });
  await expect(reportMinutes(db, instructor, session.id, 500)).rejects.toMatchObject({ code: "CONFLICT" });
  const id = (await own())[0].earningId!;
  await expect(advanceEarning(db, organizer, id, { to: "paid", paidAt: new Date(), note: null })).rejects.toMatchObject({ code: "CONFLICT" });
  await advanceEarning(db, organizer, id, { to: "approved" });
  await adjustEarning(db, organizer, id, { minutes: 100, reason: "Ders 20 dakika erken bitti" });
  await adjustEarning(db, organizer, id, { minutes: 110, reason: "Kayıt yeniden incelendi" });
  await advanceEarning(db, organizer, id, { to: "paid", paidAt: new Date(), note: "Havale" });
  const [entry] = await own();
  expect(entry).toMatchObject({ status: "paid", minutes: 110, amount: "550.00", note: "Havale" });
  expect(entry.adjustments.map((a) => [a.minutes, a.amount])).toEqual([[-20, "-100.00"], [10, "50.00"]]);
  const [original] = await db.select().from(s.earnings).where(eq(s.earnings.id, id));
  expect(original).toMatchObject({ approvedMinutes: 120, amount: "600.00" });
  await expect(db.delete(s.earningAdjustments).where(eq(s.earningAdjustments.earningId, id))).rejects.toThrow();
  expect(await db.$count(s.auditLogs, eq(s.auditLogs.action, "earning.adjusted"))).toBeGreaterThanOrEqual(2);
});

test("eğitmen yalnızca kendi hakedişini görür, ücret işlemi yapamaz", async () => {
  const { event, instructor, assistant, organizer, session, rate } = await setup();
  await rate({});
  await approveMinutes(db, organizer, { sessionId: session.id, userId: instructor.userId, minutes: 60 });
  const seen = await getPayroll(db, assistant, event.id);
  expect(seen.entries.every((e) => e.userId === assistant.userId)).toBe(true);
  expect(seen.rates).toEqual([]);
  expect(seen.totalCost).toBe(0);
  await expect(savePayRate(db, instructor, event.id, { userId: instructor.userId, role: "instructor", trainingId: null, unit: "hour", unitRate: "9999", validFrom: hours(-1) })).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(approveMinutes(db, instructor, { sessionId: session.id, userId: instructor.userId, minutes: 60 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  const { actor } = await participantActor(db, event.id);
  await expect(getPayroll(db, actor, event.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
});

test("aynı süre iki kez eş zamanlı onaylanamaz; tarife yoksa ve organizatörün kendi süresiyse onay verilmez", async () => {
  const { event, instructor, organizer, session, rate, training } = await setup();
  const approve = () => approveMinutes(db, organizer, { sessionId: session.id, userId: instructor.userId, minutes: 60 });
  await expect(approve()).rejects.toMatchObject({ code: "NOT_FOUND" });
  await rate({});
  const results = await Promise.allSettled([approve(), approve()]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  await db.insert(s.eventRoles).values({ eventId: event.id, userId: organizer.userId, role: "instructor" });
  await db.insert(s.trainingStaff).values({ trainingId: training.id, userId: organizer.userId, role: "instructor" });
  await expect(approveMinutes(db, organizer, { sessionId: session.id, userId: organizer.userId, minutes: 60 })).rejects.toMatchObject({ code: "FORBIDDEN" });
});

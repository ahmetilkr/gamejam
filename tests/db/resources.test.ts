import { eq } from "drizzle-orm";
import { afterAll, describe, expect, test } from "vitest";
import * as s from "@/db/schema";
import { adjustEarning, approveMinutes, savePayRate } from "@/modules/payroll/payroll";
import { getBudget, saveBudgetEntry, saveMeal } from "@/modules/resources/budget";
import { allocate, deleteResource, getInventory, listOrganizerTasks, peakUsage, removeAllocation, saveEquipment, saveOrganizerTask, saveWorkspace } from "@/modules/resources/inventory";
import { addSupport, deleteSponsor, listSponsors, saveSponsor } from "@/modules/resources/sponsors";
import { adminActor, hours, openEvent } from "../setup/application-fixtures";
import { roleActor } from "../setup/auth-fixtures";
import { camp, notificationsOf, sessionAt } from "../setup/camp-fixtures";
import { jam } from "../setup/jam-fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
afterAll(close);

test("en yüksek kullanım yalnızca çakışan süreleri toplar", () => {
  const slot = (from: number, to: number, quantity: number) => ({ startsAt: new Date(from), endsAt: new Date(to), quantity });
  expect(peakUsage([slot(0, 10, 3), slot(10, 20, 4), slot(5, 12, 2)])).toBe(6);
  expect(peakUsage([])).toBe(0);
});

test("bütçe eğitmen ücretini, düzeltmeyi, sponsoru ve ikramı bir kez sayar; ayni desteği ayrı gösterir", async () => {
  const admin = await adminActor(db);
  const { event, instructor, training } = await camp(db, admin);
  const session = await sessionAt(db, training, -5);
  await savePayRate(db, admin, event.id, { userId: instructor.userId, role: "instructor", trainingId: null, unit: "hour", unitRate: "300", validFrom: hours(-100) });
  await approveMinutes(db, admin, { sessionId: session.id, userId: instructor.userId, minutes: 120 });
  const [earning] = await db.select({ id: s.earnings.id }).from(s.earnings).innerJoin(s.workLogs, eq(s.workLogs.id, s.earnings.workLogId)).where(eq(s.workLogs.sessionId, session.id));
  await adjustEarning(db, admin, earning.id, { minutes: 90, reason: "Erken bitti" });

  await saveSponsor(db, admin, event.id, null, { name: "Örnek Stüdyo", url: "https://studyo.example.test", category: "Altın", logoToken: null });
  const [sponsor] = await listSponsors(db, admin, event.id);
  await addSupport(db, admin, event.id, { sponsorId: sponsor.id, kind: "cash", description: null, value: "5000.50" });
  await addSupport(db, admin, event.id, { sponsorId: sponsor.id, kind: "in_kind", description: "10 klavye", value: "2000" });
  await saveMeal(db, admin, event.id, { mealDate: "2027-03-01", meal: "lunch", headcount: 40, cost: "900" });
  await saveMeal(db, admin, event.id, { mealDate: "2027-03-01", meal: "lunch", headcount: 45, cost: "1000" });
  const entry = { direction: "expense" as const, category: "Ulaşım", description: "Otobüs", plannedAmount: "800", actualAmount: null, entryDate: "2027-03-01" };
  await saveBudgetEntry(db, admin, event.id, null, entry);
  await saveBudgetEntry(db, admin, event.id, null, { ...entry, category: "ulaşım", description: "Taksi", plannedAmount: "100.10", actualAmount: "90.20" });

  const budget = await getBudget(db, admin, event.id);
  expect(budget.lines).toEqual([
    { direction: "income", label: "Sponsor desteği (nakdi)", planned: 5000.5, actual: 5000.5 }, { direction: "expense", label: "Eğitmen ücretleri", planned: 450, actual: 450 },
    { direction: "expense", label: "Yemek ve ikram", planned: 1000, actual: 1000 }, { direction: "expense", label: "Ulaşım", planned: 900.1, actual: 90.2 },
  ]);
  expect(budget).toMatchObject({ inKind: 2000, income: { actual: 5000.5 }, expense: { planned: 2350.1, actual: 1540.2 } });
  await expect(getBudget(db, instructor, event.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(deleteSponsor(db, admin, event.id, sponsor.id)).rejects.toMatchObject({ code: "CONFLICT" });
  const other = await openEvent(db, admin);
  await expect(addSupport(db, admin, other.id, { sponsorId: sponsor.id, kind: "cash", description: null, value: "1" })).rejects.toMatchObject({ code: "NOT_FOUND" });
});

describe("kaynaklar", () => {
  test("eş zamanlı ayırmalar envanteri aşamaz; çakışmayan saat serbesttir", async () => {
    const admin = await adminActor(db);
    const { event, teams } = await jam(db, admin, 4);
    await saveEquipment(db, admin, event.id, null, { name: "Dizüstü", quantity: 3 });
    const [laptop] = (await getInventory(db, admin, event.id)).equipment;
    const book = (i: number, from: number, to: number) => allocate(db, admin, event.id, { teamId: teams[i].team.id, resource: { kind: "equipment", id: laptop.id }, quantity: 1, startsAt: hours(from), endsAt: hours(to) });
    const results = await Promise.allSettled([0, 1, 2, 3].map((i) => book(i, 1, 5)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    await book(3, 6, 8);
    await expect(saveEquipment(db, admin, event.id, laptop.id, { name: "Dizüstü", quantity: 2 })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(deleteResource(db, admin, event.id, "equipment", laptop.id)).rejects.toMatchObject({ code: "CONFLICT" });
    const { allocations } = await getInventory(db, admin, event.id);
    for (const a of allocations) await removeAllocation(db, admin, event.id, a.id);
    await deleteResource(db, admin, event.id, "equipment", laptop.id);
    expect((await getInventory(db, admin, event.id)).equipment).toEqual([]);
  });

  test("çalışma alanı kapasitesi kişi sayısına göre denetlenir; başka etkinliğin kaynağı kullanılamaz", async () => {
    const admin = await adminActor(db);
    const { event, teams } = await jam(db, admin, 3);
    await saveWorkspace(db, admin, event.id, { name: "Lab 1", capacity: 2 });
    await saveWorkspace(db, admin, event.id, { name: "Oda", capacity: null });
    const { workspaces } = await getInventory(db, admin, event.id);
    const book = (i: number, name: string, eventId = event.id) => allocate(db, admin, eventId, { teamId: teams[i].team.id, resource: { kind: "workspace", id: workspaces.find((w) => w.name === name)!.id }, quantity: 1, startsAt: hours(1), endsAt: hours(2) });
    await book(0, "Lab 1");
    await expect(book(0, "Lab 1")).rejects.toMatchObject({ code: "CONFLICT" });
    await book(1, "Lab 1");
    await expect(book(2, "Lab 1")).rejects.toMatchObject({ code: "CONFLICT" });
    await book(2, "Oda");
    await expect(book(1, "Oda")).rejects.toMatchObject({ code: "CONFLICT" });
    const other = await jam(db, admin);
    await expect(allocate(db, admin, other.event.id, { teamId: other.teams[0].team.id, resource: { kind: "workspace", id: workspaces[0].id }, quantity: 1, startsAt: hours(1), endsAt: hours(2) })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(getInventory(db, teams[0].actor, event.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  test("görev yalnızca organizatöre verilir ve bir kez bildirilir", async () => {
    const admin = await adminActor(db);
    const event = await openEvent(db, admin);
    const [one, two, jury] = [await roleActor(db, event.id, "organizer"), await roleActor(db, event.id, "organizer"), await roleActor(db, event.id, "jury")];
    const task = { title: "Salonu ayarla", assigneeId: two.userId, dueAt: hours(24), status: "todo" as const };
    await saveOrganizerTask(db, one, event.id, null, task);
    const [saved] = (await listOrganizerTasks(db, two, event.id)).tasks;
    await saveOrganizerTask(db, two, event.id, saved.id, { ...task, status: "done" });
    expect((await listOrganizerTasks(db, one, event.id)).tasks[0]).toMatchObject({ status: "done", assigneeId: two.userId });
    expect((await notificationsOf(db, two.userId)).filter((n) => n.type === "task")).toHaveLength(1);
    await expect(saveOrganizerTask(db, one, event.id, null, { ...task, assigneeId: jury.userId })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(listOrganizerTasks(db, jury, event.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

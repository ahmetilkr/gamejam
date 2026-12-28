import { afterAll, expect, test } from "vitest";
import * as s from "@/db/schema";
import { can } from "@/modules/auth/authorization";
import { listPanelTasks } from "@/modules/events/panel";
import { adminActor, openEvent, verifiedApplicant } from "../setup/application-fixtures";
import { roleActor } from "../setup/auth-fixtures";
import { camp, sessionAt } from "../setup/camp-fixtures";
import { jam } from "../setup/jam-fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
afterAll(close);

test("panel her role kendi bekleyen işini gösterir, başkasınınkini göstermez (25.3)", async () => {
  const admin = await adminActor(db);
  const event = await openEvent(db, admin);
  await verifiedApplicant(db, admin, event.id);
  const organizer = await roleActor(db, event.id, "organizer");
  const jury = await roleActor(db, event.id, "jury");
  expect((await listPanelTasks(db, organizer, [event.id])).map((t) => t.href)).toContain(`/etkinlikler/${event.id}/basvurular`);
  expect(await listPanelTasks(db, jury, [event.id])).toEqual([]);

  const school = await camp(db, admin);
  const session = await sessionAt(db, school.training, -3);
  const next = await sessionAt(db, school.training, 24);
  const teacher = await listPanelTasks(db, school.instructor, [school.event.id]);
  expect(teacher.map((t) => t.href)).toEqual([session, next].map((x) => `/etkinlikler/${school.event.id}/oturumlar/${x.id}`));

  const { event: contest, teams: [first] } = await jam(db, admin);
  const [task] = await listPanelTasks(db, first.actor, [contest.id]);
  expect(task).toMatchObject({ href: `/etkinlikler/${contest.id}/takimlar/${first.team.id}/oyun` });
  // Rolü olmayan etkinliğin kimliği elle gönderilse de iş dönmez.
  expect(can(first.actor, "event.view", { eventId: event.id })).toBe(false);
  expect(await listPanelTasks(db, first.actor, [event.id])).toEqual([]);
});

import { and, eq, isNull } from "drizzle-orm";
import { afterAll, describe, expect, test } from "vitest";
import * as s from "@/db/schema";
import { getActorAgain } from "../setup/actor";
import { addDevlog, getWorkspace, saveTask, updateTeam } from "@/modules/teams/workspace";
import { getOwnInputs, inputName, listInputProgress, listTeamInputs, saveInputTypes, saveOwnInputs } from "@/modules/teams/creative-inputs";
import { applyTeams, dissolveTeams, getTeamsOverview, moveMember, previewTeams } from "@/modules/teams/generation";
import { withdrawParticipant } from "@/modules/participants/withdraw";
import { adminActor, APP_URL, hours, openEvent } from "../setup/application-fixtures";
import { roleActor } from "../setup/auth-fixtures";
import { notificationsOf, participantActor } from "../setup/camp-fixtures";
import { jam } from "../setup/jam-fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
afterAll(close);

async function group(programmers: number, designers: number, teamCount = 2) {
  const admin = await adminActor(db);
  const event = await openEvent(db, admin);
  await db.update(s.eventSettings).set({ teamCount, programmersPerTeam: 2, designersPerTeam: 1 }).where(eq(s.eventSettings.eventId, event.id));
  const people = [];
  for (let i = 0; i < programmers + designers; i++) people.push(await participantActor(db, event.id, i < programmers ? "programmer" : "designer"));
  return { admin, event, people };
}

describe("yaratıcı girdiler", () => {
  const counts = { concept: 2, color: 2, sentence: 1 };
  test("girdiler son tarihe kadar düzenlenir; organizatör yalnızca eksik sayısını görür", async () => {
    const { admin, event, people: [{ actor }] } = await group(1, 0);
    await saveInputTypes(db, admin, event.id, { counts, dueAt: hours(5) });
    const types = (await getOwnInputs(db, actor, event.id))!;
    const type = (kind: string) => types.find((t) => t.kind === kind)!.id;
    await saveOwnInputs(db, actor, event.id, { [inputName(type("concept"), 1)]: "zaman", [inputName(type("color"), 1)]: "#ff0000" });
    await saveOwnInputs(db, actor, event.id, { [inputName(type("concept"), 1)]: "ışık", [inputName(type("color"), 1)]: "#ff0000", [inputName(type("sentence"), 1)]: "Gece bitmez." });
    expect((await getOwnInputs(db, actor, event.id))!.find((t) => t.kind === "concept")!.values).toEqual(["ışık", ""]);
    await expect(saveOwnInputs(db, actor, event.id, { [inputName(type("color"), 1)]: "kırmızı" })).rejects.toMatchObject({ name: "FieldErrors" });
    const progress = await listInputProgress(db, admin, event.id);
    expect(progress).toMatchObject({ expected: 5, rows: [{ given: 3 }] });
    expect(JSON.stringify(progress)).not.toContain("ışık");
    await expect(saveInputTypes(db, admin, event.id, { counts: { ...counts, sentence: 0 }, dueAt: hours(5) })).rejects.toMatchObject({ code: "CONFLICT" });
    await db.update(s.creativeInputTypes).set({ dueAt: hours(-1) }).where(eq(s.creativeInputTypes.eventId, event.id));
    await expect(saveOwnInputs(db, actor, event.id, {})).rejects.toMatchObject({ code: "CLOSED" });
  });

  test("girdileri yalnızca aynı takımdakiler görür", async () => {
    const admin = await adminActor(db);
    const { event, teams: [a, b] } = await jam(db, admin);
    await saveInputTypes(db, admin, event.id, { counts, dueAt: hours(5) });
    const [type] = (await getOwnInputs(db, a.actor, event.id))!.filter((t) => t.kind === "sentence");
    await saveOwnInputs(db, a.actor, event.id, { [inputName(type.id, 1)]: "Gece bitmez." });
    expect((await listTeamInputs(db, a.actor, a.team.id)).map((i) => i.value)).toEqual(["Gece bitmez."]);
    await expect(listTeamInputs(db, b.actor, a.team.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("takım oluşturma", () => {
  test("ön izleme onaylanınca takım olur; yetersiz tasarımcıda hiçbir kayıt oluşmaz", async () => {
    const { admin, event, people } = await group(4, 1);
    await expect(previewTeams(db, admin, event.id)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await db.$count(s.teamGenerations, eq(s.teamGenerations.eventId, event.id))).toBe(0);
    await participantActor(db, event.id, "designer");
    const first = await previewTeams(db, admin, event.id);
    const second = await previewTeams(db, admin, event.id);
    expect(await db.$count(s.teams, eq(s.teams.eventId, event.id))).toBe(0);
    await expect(applyTeams(db, admin, first.id)).rejects.toMatchObject({ code: "CONFLICT" });
    const results = await Promise.allSettled([applyTeams(db, admin, second.id), applyTeams(db, admin, second.id)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.$count(s.teamMembers, eq(s.teamMembers.eventId, event.id))).toBe(6);
    expect((await notificationsOf(db, people[0].actor.userId)).map((n) => n.content.title)).toContain("Takımın belli oldu");
    await dissolveTeams(db, admin, event.id);
    await applyTeams(db, admin, (await previewTeams(db, admin, event.id)).id);
    expect((await getTeamsOverview(db, admin, event.id)).generations.map((g) => g.status)).toEqual(["applied", "cancelled", "cancelled"]);
    await expect(previewTeams(db, people[0].actor, event.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  test("ön izlemeden sonra katılımcı ayrılırsa eski sonuç uygulanamaz", async () => {
    const { admin, event, people } = await group(5, 2);
    const preview = await previewTeams(db, admin, event.id);
    await withdrawParticipant(db, admin, people[0].participant.id, "Vazgeçti", APP_URL);
    await expect(applyTeams(db, admin, preview.id)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  test("elle taşıma gerekçesiyle geçmişe yazılır; başka etkinliğin takımına taşınamaz", async () => {
    const admin = await adminActor(db);
    const { event, teams: [a, b] } = await jam(db, admin);
    await moveMember(db, admin, event.id, { participantId: a.participant.id, teamId: b.team.id, reason: "Denge" });
    const { changes } = await getTeamsOverview(db, admin, event.id);
    expect(changes.map((c) => [c.action, c.reason]).sort()).toEqual([["added", "Denge"], ["transferred", "Denge"]]);
    const other = await jam(db, admin);
    await expect(moveMember(db, admin, event.id, { participantId: a.participant.id, teamId: other.teams[0].team.id, reason: "x" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await db.$count(s.teamMembers, and(eq(s.teamMembers.participantId, a.participant.id), isNull(s.teamMembers.leftAt)))).toBe(1);
  });
});

test("ayrılan üyenin takım ve etkinlik yetkileri hemen biter", async () => {
  const admin = await adminActor(db);
  const { event, teams: [a, b] } = await jam(db, admin);
  await expect(withdrawParticipant(db, b.actor, a.participant.id, "x", APP_URL)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await withdrawParticipant(db, admin, a.participant.id, "Hastalandı", APP_URL);
  const again = await getActorAgain(db, a.actor);
  expect(again.roles).toEqual([]);
  for (const actor of [again, a.actor]) { // elinde eski yetki nesnesi olan istek de geçemez
    await expect(addDevlog(db, actor, a.team.id, "x")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(getWorkspace(db, actor, event.id, a.team.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  }
  const [change] = await db.select().from(s.teamChanges).where(eq(s.teamChanges.participantId, a.participant.id));
  expect(change).toMatchObject({ action: "left", reason: "Hastalandı" });
});

test("çalışma alanı yalnızca takıma ve eğitim ekibine açıktır; görev takım dışına verilmez", async () => {
  const admin = await adminActor(db);
  const { event, teams: [a, b] } = await jam(db, admin);
  await saveTask(db, a.actor, a.team.id, { taskId: null, title: "Menü", assigneeId: a.participant.id, status: "todo" });
  await addDevlog(db, a.actor, a.team.id, "Karakter yürüyor");
  await updateTeam(db, a.actor, a.team.id, { name: "Işık Avcıları", profile: "Merhaba", repositoryUrl: "https://github.com/ornek/oyun", logoToken: null, removeLogo: false });
  const view = await getWorkspace(db, a.actor, event.id, a.team.id);
  expect(view).toMatchObject({ isMember: true, team: { name: "Işık Avcıları" }, tasks: [{ title: "Menü" }], logs: [{ body: "Karakter yürüyor" }] });
  expect((await getWorkspace(db, await roleActor(db, event.id, "instructor"), event.id, a.team.id)).isMember).toBe(false);
  await expect(getWorkspace(db, b.actor, event.id, a.team.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(getWorkspace(db, await roleActor(db, event.id, "jury"), event.id, a.team.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(saveTask(db, a.actor, a.team.id, { taskId: null, title: "x", assigneeId: b.participant.id, status: "todo" })).rejects.toMatchObject({ code: "INVALID_INPUT" });
  await expect(updateTeam(db, b.actor, b.team.id, { name: "ışık avcıları", profile: null, repositoryUrl: null, logoToken: null, removeLogo: false })).rejects.toMatchObject({ code: "CONFLICT" });
});

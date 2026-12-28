import { eq } from "drizzle-orm";
import { afterAll, expect, test } from "vitest";
import * as s from "@/db/schema";
import { submitVersion } from "@/modules/games/games";
import { adminActor, applicationInput, openEvent, submit, temporaryStorage } from "../setup/application-fixtures";
import { jam, noRoot, submittedGame } from "../setup/jam-fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
const { storage, remove } = temporaryStorage();
afterAll(async () => { remove(); await close(); });

test("aynı anda gelen 40 farklı başvurunun hepsi bir kez kaydedilir (25.21)", { timeout: 30_000 }, async () => {
  const event = await openEvent(db, await adminActor(db));
  const inputs = [];
  for (let i = 0; i < 40; i++) inputs.push(await applicationInput(db, storage, event.id));
  await Promise.all(inputs.map((input) => submit(db, storage, input)));
  const rows = await db.select().from(s.applications).where(eq(s.applications.eventId, event.id));
  expect(rows.map((r) => r.studentNo).sort()).toEqual(inputs.map((i) => i.studentNo).sort());
  expect(rows.every((r) => r.transcriptFileId)).toBe(true);
});

test("takımın aynı anda gönderdiği 10 sürüm ayrı numara alır, tek sürüm kesinleşir (25.21)", async () => {
  const { teams: [first] } = await jam(db, await adminActor(db));
  const game = await submittedGame(db, first.actor, first.team.id);
  await Promise.all(Array.from({ length: 10 }, (_, i) => submitVersion(db, first.actor, first.team.id, { fileToken: null, url: `https://oyun.example.test/v${i + 2}`, isHtml5: false, note: null }, noRoot)));
  const versions = await db.select().from(s.gameVersions).where(eq(s.gameVersions.gameId, game.id));
  expect(versions.map((v) => v.versionNo).sort((a, b) => a - b)).toEqual(Array.from({ length: 11 }, (_, i) => i + 1));
  expect(versions.filter((v) => v.isFinal)).toHaveLength(1);
});

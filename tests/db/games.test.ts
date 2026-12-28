import type { AddressInfo } from "node:net";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import * as s from "@/db/schema";
import { findReadableFile } from "@/modules/files/access";
import { receiveUpload } from "@/modules/files/uploads";
import { createGameServer } from "@/modules/games/game-server";
import { addScreenshot, chooseFinalVersion, getGamePage, getTeamGame, removeScreenshot, saveGameDetails, setGamePublished, submitVersion } from "@/modules/games/games";
import { createPlayUrl, findHtml5Root } from "@/modules/games/html5";
import { announceTopic, extendDeadline, getJamProgress, getJamTopic, remindSubmissions, saveJamTopic } from "@/modules/jam/jam";
import { listSupportRequests, openSupportRequest, replySupport, resolveSupport } from "@/modules/jam/support";
import { updateTeam } from "@/modules/teams/workspace";
import { adminActor, APP_URL, hours, once, temporaryStorage } from "../setup/application-fixtures";
import { roleActor } from "../setup/auth-fixtures";
import { notificationsOf } from "../setup/camp-fixtures";
import { gameDetails, jam, noRoot, setJam, submittedGame } from "../setup/jam-fixtures";
import { openTestDatabase } from "../setup/test-database";
import { zipOf } from "../setup/zip";

const { db, close } = openTestDatabase();
const disk = temporaryStorage();
const SECRET = "test-anahtari-".padEnd(40, "x");
const server = createGameServer({ db, storage: disk.storage, secret: SECRET, appUrl: APP_URL });
let base = "";
beforeAll(async () => { await new Promise<void>((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
afterAll(async () => { server.closeAllConnections(); server.close(); disk.remove(); await close(); });
const link = { fileToken: null, url: "https://oyun.example.test/v1", isHtml5: false, note: null };
const rootOf = async (key: string) => findHtml5Root(await disk.storage.localPath(key));

describe("yarışma teması", () => {
  test("zamanından önce organizatör dışında kimse okuyamaz, zamanı gelince kendiliğinden açılır", async () => {
    const admin = await adminActor(db);
    const { event, teams: [{ actor }] } = await jam(db, admin);
    await saveJamTopic(db, admin, event.id, { topic: "Gizli tema: yankı", revealAt: hours(2) });
    for (const reader of [actor, null, await roleActor(db, event.id, "jury"), await roleActor(db, event.id, "instructor")]) {
      expect(await getJamTopic(db, reader, event.id)).toMatchObject({ topic: null, isRevealed: false });
    }
    await announceTopic(db, event.id, APP_URL); // iş erken çalışsa da sızdırmaz
    const written = JSON.stringify([await notificationsOf(db, actor.userId), await db.select().from(s.auditLogs).where(eq(s.auditLogs.eventId, event.id)), await db.select().from(s.jobs)]);
    expect(written).not.toContain("yankı");
    await expect(saveJamTopic(db, actor, event.id, { topic: "x", revealAt: hours(1) })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await db.update(s.jamTopics).set({ revealAt: hours(-0.01) }).where(eq(s.jamTopics.eventId, event.id));
    expect((await getJamTopic(db, null, event.id))!.topic).toBe("Gizli tema: yankı");
    await announceTopic(db, event.id, APP_URL);
    await announceTopic(db, event.id, APP_URL);
    expect((await notificationsOf(db, actor.userId)).filter((n) => n.type === "topic")).toHaveLength(1);
    await expect(saveJamTopic(db, admin, event.id, { topic: "Değişti", revealAt: hours(1) })).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("teslim", () => {
  test("sürümler numaralanır, son sürüm kesinleşir, takım başka sürümü seçebilir", async () => {
    const admin = await adminActor(db);
    const { event, teams: [a, b] } = await jam(db, admin);
    await expect(submitVersion(db, a.actor, a.team.id, link, noRoot)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await saveGameDetails(db, a.actor, a.team.id, { ...gameDetails(), credits: [{ participantId: a.participant.id, contribution: "Kod" }] });
    await Promise.all([1, 2, 3].map(() => submitVersion(db, a.actor, a.team.id, link, noRoot)));
    let { versions } = (await getTeamGame(db, a.actor, a.team.id))!;
    expect(versions.map((v) => [v.version.versionNo, v.version.isFinal])).toEqual([[3, true], [2, false], [1, false]]);
    await chooseFinalVersion(db, a.actor, a.team.id, versions[1].version.id);
    ({ versions } = (await getTeamGame(db, a.actor, a.team.id))!);
    expect(versions.filter((v) => v.version.isFinal).map((v) => v.version.versionNo)).toEqual([2]);
    await expect(submitVersion(db, b.actor, a.team.id, link, noRoot)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(saveGameDetails(db, a.actor, a.team.id, { ...gameDetails(), credits: [{ participantId: b.participant.id, contribution: "Kod" }] })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect((await getJamProgress(db, admin, event.id)).teams[0]).toMatchObject({ versionCount: 3, gameStatus: "submitted" });
  });

  test("başlamadan ve süre bitince teslim ve değişiklik reddedilir; ek süre yalnızca o takıma açılır", async () => {
    const admin = await adminActor(db);
    const { event, teams: [a, b] } = await jam(db, admin);
    const game = await submittedGame(db, a.actor, a.team.id);
    const [version] = await db.select().from(s.gameVersions).where(eq(s.gameVersions.gameId, game.id));
    await expect(setGamePublished(db, admin, game.id, true)).rejects.toMatchObject({ code: "CLOSED" });
    await setJam(db, admin, event.id, 1, 5);
    await expect(saveGameDetails(db, a.actor, a.team.id, gameDetails())).rejects.toMatchObject({ code: "CLOSED" });
    await setJam(db, admin, event.id, -5, -0.001);
    for (const late of [() => submitVersion(db, a.actor, a.team.id, link, noRoot), () => saveGameDetails(db, a.actor, a.team.id, gameDetails("Yeni")), () => chooseFinalVersion(db, a.actor, a.team.id, version.id)]) {
      await expect(late()).rejects.toMatchObject({ code: "CLOSED" });
    }
    await expect(extendDeadline(db, a.actor, event.id, { teamId: a.team.id, newDeadline: hours(2), reason: "x" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(extendDeadline(db, admin, event.id, { teamId: a.team.id, newDeadline: hours(-1), reason: "Kesinti" })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await extendDeadline(db, admin, event.id, { teamId: a.team.id, newDeadline: hours(2), reason: "Elektrik kesildi" });
    await submitVersion(db, a.actor, a.team.id, link, noRoot);
    await expect(saveGameDetails(db, b.actor, b.team.id, gameDetails())).rejects.toMatchObject({ code: "CLOSED" });
    await expect(setGamePublished(db, admin, game.id, true)).rejects.toMatchObject({ code: "CLOSED" });
  });

  test("teslim hatırlatması yalnızca oyun göndermeyen takıma bir kez gider", async () => {
    const admin = await adminActor(db);
    const { event, teams: [a, b] } = await jam(db, admin);
    await submittedGame(db, a.actor, a.team.id);
    await remindSubmissions(db, event.id, 24, APP_URL);
    await remindSubmissions(db, event.id, 24, APP_URL);
    await remindSubmissions(db, event.id, 2, APP_URL); // teslime 5 saat var: iki saatlik hatırlatma için erken
    const count = async (id: string) => (await notificationsOf(db, id)).filter((n) => n.type === "reminder").length;
    expect([await count(a.actor.userId), await count(b.actor.userId)]).toEqual([0, 1]);
  });

  test("yayınlanmamış oyunu ziyaretçi ve başka takım göremez; yayından sonra herkes görür", async () => {
    const admin = await adminActor(db);
    const { event, teams: [a, b] } = await jam(db, admin);
    const jury = await roleActor(db, event.id, "jury");
    const game = await submittedGame(db, a.actor, a.team.id);
    const upload = await receiveUpload(db, disk.storage, a.actor, { purpose: "game_build", eventId: event.id, name: "oyun.zip", body: once(zipOf([["oyun.exe", "MZ"]])) });
    await submitVersion(db, a.actor, a.team.id, { ...link, url: null, fileToken: upload.token }, noRoot);
    for (const actor of [null, b.actor, jury]) {
      expect(await getGamePage(db, actor, game.slug)).toBeNull();
      expect(await findReadableFile(db, actor, upload.fileId)).toBeNull();
    }
    await setJam(db, admin, event.id, -5, -0.001);
    expect(await getGamePage(db, jury, game.slug)).not.toBeNull();
    await setGamePublished(db, admin, game.id, true);
    expect((await getGamePage(db, null, game.slug))!.game.name).toBe("Yıldız Avı");
    expect(await findReadableFile(db, null, upload.fileId)).not.toBeNull();
    await setGamePublished(db, admin, game.id, false);
    expect(await getGamePage(db, null, game.slug)).toBeNull();
  });
});

test("ekran görüntüsü ve logo yalnızca yetkilinin okuyabildiği dosyadır; silinen görsel erişilemez", async () => {
  const admin = await adminActor(db);
  const { event, teams: [a, b] } = await jam(db, admin);
  const image = await sharp({ create: { width: 64, height: 36, channels: 3, background: "#123456" } }).png().toBuffer();
  const upload = (purpose: "game_image" | "team_logo") => receiveUpload(db, disk.storage, a.actor, { purpose, eventId: event.id, name: "gorsel.png", body: once(image) });
  const [shot, logo] = [await upload("game_image"), await upload("team_logo")];
  await expect(addScreenshot(db, a.actor, a.team.id, { token: shot.token, caption: null })).rejects.toMatchObject({ code: "NOT_FOUND" });
  await saveGameDetails(db, a.actor, a.team.id, gameDetails());
  await addScreenshot(db, a.actor, a.team.id, { token: shot.token, caption: "Bölüm 1" });
  await updateTeam(db, a.actor, a.team.id, { name: "Takım 1", profile: null, repositoryUrl: null, logoToken: logo.token, removeLogo: false });
  const { media: [media] } = (await getTeamGame(db, a.actor, a.team.id))!;
  expect(media.caption).toBe("Bölüm 1");
  expect(await findReadableFile(db, a.actor, shot.fileId)).not.toBeNull();
  for (const actor of [null, b.actor]) expect(await findReadableFile(db, actor, shot.fileId)).toBeNull();
  expect(await findReadableFile(db, b.actor, logo.fileId)).not.toBeNull();
  expect(await findReadableFile(db, null, logo.fileId)).toBeNull();
  await expect(removeScreenshot(db, b.actor, a.team.id, media.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await removeScreenshot(db, a.actor, a.team.id, media.id);
  expect(await findReadableFile(db, a.actor, shot.fileId)).toBeNull();
});

describe("HTML5 oyun sunucusu", () => {
  async function playable(entries: [string, string][]) {
    const admin = await adminActor(db);
    const { event, teams: [{ actor, team }] } = await jam(db, admin);
    await saveGameDetails(db, actor, team.id, gameDetails());
    const { token } = await receiveUpload(db, disk.storage, actor, { purpose: "game_build", eventId: event.id, name: "web.zip", body: once(zipOf(entries)) });
    return submitVersion(db, actor, team.id, { fileToken: token, url: null, isHtml5: true, note: null }, rootOf);
  }

  test("oyun yalnızca imzalı adresten, izole başlıklarla sunulur", async () => {
    const version = await playable([["build/index.html", "<h1>Oyun</h1>"], ["build/js/a b.js", "1"], ["build/veri.wasm.gz", "x"]]);
    const url = createPlayUrl(base, SECRET, version.id);
    const response = await fetch(url);
    expect(await response.text()).toBe("<h1>Oyun</h1>");
    const csp = response.headers.get("content-security-policy")!;
    expect(csp).toContain("sandbox allow-scripts allow-pointer-lock;");
    expect(csp).not.toContain("allow-same-origin");
    expect(csp).toContain(`frame-ancestors ${APP_URL}`);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect((await fetch(url.replace("index.html", "js/a%20b.js"))).headers.get("content-type")).toContain("javascript");
    const packed = await fetch(url.replace("index.html", "veri.wasm.gz"), { method: "HEAD" });
    expect([packed.headers.get("content-type"), packed.headers.get("content-encoding")]).toEqual(["application/wasm", "gzip"]);
    const [, id, ticket] = new URL(url).pathname.split("/");
    const [expires, signature] = ticket.split(".");
    const denied = [
      url.replace("index.html", "yok.js"), url.replace("index.html", "%2e%2e/%2e%2e/.env"), url.replace("index.html", "../../x"), url.replace(id, "00000000-0000-4000-8000-000000000000"),
      `${base}/${id}/${Number(expires) + 1}.${signature}/index.html`, `${base}/${id}/1000000000.${signature}/index.html`, `${base}/%E0%A4%A/x`, base,
    ];
    for (const bad of denied) expect((await fetch(bad)).status, bad).toBe(404);
    expect((await fetch(url, { method: "POST" })).status).toBe(404);
  });

  test("index.html olmayan arşiv tarayıcı oyunu sayılmaz", async () => {
    await expect(playable([["oku.txt", "x"], ["a/index.html", "x"]])).rejects.toMatchObject({ code: "FILE_REJECTED" });
  });
});

test("destek talebini takım açar, eğitmen üstlenip cevaplar, başka takım göremez", async () => {
  const admin = await adminActor(db);
  const { event, teams: [a, b] } = await jam(db, admin);
  const instructor = await roleActor(db, event.id, "instructor");
  await openSupportRequest(db, a.actor, a.team.id, { subject: "Çarpışma çalışmıyor", body: "Karakter duvardan geçiyor" });
  expect((await notificationsOf(db, instructor.userId)).map((n) => n.type)).toContain("support");
  const [request] = await listSupportRequests(db, instructor, event.id);
  expect(await listSupportRequests(db, b.actor, event.id)).toEqual([]);
  await expect(replySupport(db, b.actor, request.id, "x")).rejects.toMatchObject({ code: "NOT_FOUND" });
  await replySupport(db, instructor, request.id, "Katmanlara bak");
  expect((await listSupportRequests(db, a.actor, event.id))[0]).toMatchObject({ status: "in_progress", assignee: "Deneme Kişisi", messages: [{}, { body: "Katmanlara bak" }] });
  await resolveSupport(db, a.actor, request.id);
  await expect(replySupport(db, instructor, request.id, "x")).rejects.toMatchObject({ code: "CONFLICT" });
});

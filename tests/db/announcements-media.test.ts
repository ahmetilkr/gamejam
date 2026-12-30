import { and, eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, describe, expect, test } from "vitest";
import * as s from "@/db/schema";
import { deleteAnnouncement, listAnnouncements, publishAnnouncement, saveAnnouncement } from "@/modules/announcements/announcements";
import type { Actor } from "@/modules/auth/authorization";
import { setEventStatus } from "@/modules/events/management";
import { findReadableFile } from "@/modules/files/access";
import { receiveUpload, removeExpiredUploads } from "@/modules/files/uploads";
import { addComment, createPost, deletePost, hideComment, listPosts, listReports, moderatePost, reportPost, saveAlbum, toggleLike, type MediaVisibility } from "@/modules/media/media";
import { adminActor, APP_URL, hours, once, openEvent, temporaryStorage } from "../setup/application-fixtures";
import { roleActor } from "../setup/auth-fixtures";
import { notificationsOf } from "../setup/camp-fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
const disk = temporaryStorage();
afterAll(async () => { disk.remove(); await close(); });

test("duyuru yalnızca seçilen role, zamanı gelince görünür ve bir kez bildirilir", async () => {
  const admin = await adminActor(db);
  const event = await openEvent(db, admin);
  const [organizer, jury, participant] = [await roleActor(db, event.id, "organizer"), await roleActor(db, event.id, "jury"), await roleActor(db, event.id, "participant")];
  const outsider = await roleActor(db, (await openEvent(db, admin)).id, "organizer");
  const input = { title: "Jüri toplantısı", body: "Saat 10'da", roles: ["jury" as const], publishAt: null, sendsEmail: true };
  const id = await saveAnnouncement(db, organizer, event.id, null, input);
  await publishAnnouncement(db, id, APP_URL);
  await publishAnnouncement(db, id, APP_URL);
  expect((await listAnnouncements(db, jury, event.id)).map((a) => a.id)).toEqual([id]);
  expect(await listAnnouncements(db, participant, event.id)).toEqual([]);
  expect((await notificationsOf(db, jury.userId)).filter((n) => n.type === "announcement")).toHaveLength(1);
  expect(await db.$count(s.emailOutbox, and(eq(s.emailOutbox.recipient, jury.email), eq(s.emailOutbox.templateKey, "notification")))).toBe(1);
  expect(await notificationsOf(db, participant.userId)).toEqual([]);

  const later = await saveAnnouncement(db, organizer, event.id, null, { ...input, title: "Yarın", roles: [], publishAt: hours(24) });
  await publishAnnouncement(db, later, APP_URL); // iş erken çalışsa da yayınlamaz
  expect(await listAnnouncements(db, participant, event.id)).toEqual([]);
  expect(await notificationsOf(db, participant.userId)).toEqual([]);
  await db.update(s.announcements).set({ publishAt: hours(-1) }).where(eq(s.announcements.id, later));
  expect((await listAnnouncements(db, participant, event.id)).map((a) => a.title)).toEqual(["Yarın"]);
  await expect(saveAnnouncement(db, organizer, event.id, later, input)).rejects.toMatchObject({ code: "CONFLICT" });

  for (const actor of [participant, jury, outsider]) await expect(saveAnnouncement(db, actor, event.id, null, input)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(listAnnouncements(db, outsider, event.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(deleteAnnouncement(db, outsider, (await openEvent(db, admin)).id, id)).rejects.toMatchObject({ code: "FORBIDDEN" });
});

describe("medya", () => {
  const picture = () => sharp({ create: { width: 60, height: 40, channels: 3, background: "#336699" } }).png().toBuffer();
  async function gallery() {
    const admin = await adminActor(db);
    const event = await openEvent(db, admin);
    const [organizer, author, member] = [await roleActor(db, event.id, "organizer"), await roleActor(db, event.id, "participant"), await roleActor(db, event.id, "jury")];
    const outsider = await roleActor(db, (await openEvent(db, admin)).id, "organizer");
    const upload = async (actor: Actor) => (await receiveUpload(db, disk.storage, actor, { purpose: "media", eventId: event.id, name: "foto.png", body: once(await picture()) })).token;
    const share = async (actor: Actor, visibility: MediaVisibility, over: { albumId?: string; userIds?: string[]; teamIds?: string[] } = {}) => {
      const post = await createPost(db, actor, event.id, { caption: "Sahne", albumId: null, visibility, items: [{ token: await upload(actor), altText: "Sahne", takenAt: new Date() }], userIds: [], teamIds: [], ...over });
      const [item] = await db.select().from(s.mediaItems).where(eq(s.mediaItems.postId, post.id));
      return { ...post, fileId: item.fileId };
    };
    const sees = async (actor: Actor | null, post: { id: string; fileId: string }) => {
      const listed = (await listPosts(db, actor, { eventId: event.id, page: 1 })).posts.some((p) => p.id === post.id);
      expect((await findReadableFile(db, actor, post.fileId)) !== null).toBe(listed); // liste ve dosya aynı kurala uyar
      return listed;
    };
    return { admin, event, organizer, author, member, outsider, upload, share, sees };
  }

  test("onay bekleyen paylaşımı yalnızca sahibi ve organizatör görür; onaylanınca görünürlüğüne göre açılır", async () => {
    const { event, organizer, author, member, outsider, share, sees, admin } = await gallery();
    const open = await share(author, "public");
    const closed = await share(author, "event_members");
    for (const post of [open, closed]) {
      expect(await Promise.all([author, organizer, admin, member, outsider, null].map((a) => sees(a, post)))).toEqual([true, true, true, false, false, false]);
      await expect(moderatePost(db, author, post.id, "approved")).rejects.toMatchObject({ code: "FORBIDDEN" });
      await moderatePost(db, organizer, post.id, "approved");
    }
    expect(await Promise.all([member, outsider, null].map((a) => sees(a, open)))).toEqual([true, true, true]);
    expect(await Promise.all([member, outsider, null].map((a) => sees(a, closed)))).toEqual([true, false, false]);
    // Ziyaretçi paylaşanın adını görmez.
    expect((await listPosts(db, null, { eventId: event.id, page: 1 })).posts[0]).toMatchObject({ author: null, comments: [] });

    await saveAlbum(db, organizer, event.id, null, { title: "Ekip", description: null, visibility: "event_members" });
    const [album] = await db.select().from(s.albums).where(eq(s.albums.eventId, event.id));
    const inAlbum = await share(organizer, "public", { albumId: album.id });
    expect(await Promise.all([member, null].map((a) => sees(a, inAlbum)))).toEqual([true, false]);

    // Etkinlik gizlenirse herkese açık medya da kapanır (24.12).
    await db.update(s.events).set({ visibility: "private" }).where(eq(s.events.id, event.id));
    expect(await Promise.all([member, null].map((a) => sees(a, open)))).toEqual([true, false]);
  });

  test("tarih süzgeci çekim zamanına bakar; eski kayıtta paylaşım zamanı geçer", async () => {
    const { event, organizer, upload } = await gallery();
    const [friday, saturday] = [new Date("2026-03-06T18:00:00+03:00"), new Date("2026-03-07T18:00:00+03:00")];
    const post = await createPost(db, organizer, event.id, { caption: null, albumId: null, visibility: "public", items: [{ token: await upload(organizer), altText: null, takenAt: friday }], userIds: [], teamIds: [] });
    const count = async (from: Date, to: Date) => (await listPosts(db, organizer, { eventId: event.id, from, to, page: 1 })).total;
    expect((await listPosts(db, null, { eventId: event.id, page: 1 })).posts[0].items[0].takenAt).toEqual(friday);
    expect(await count(friday, saturday)).toBe(1);
    expect(await count(saturday, new Date())).toBe(0);
    await db.update(s.mediaItems).set({ takenAt: null }).where(eq(s.mediaItems.postId, post.id));
    expect(await count(friday, saturday)).toBe(0);
    expect(await count(saturday, new Date(Date.now() + 60_000))).toBe(1);
  });

  test("beğeni tekildir; yorum, bildirim ve etiket yalnızca etkinlik üyelerine açıktır", async () => {
    const { event, organizer, author, member, outsider, share, upload } = await gallery();
    const post = await share(author, "public", { userIds: [member.userId] });
    await moderatePost(db, organizer, post.id, "approved");
    expect((await notificationsOf(db, member.userId)).map((n) => n.content.title)).toContain("Bir paylaşımda etiketlendin");
    await toggleLike(db, member, post.id);
    await toggleLike(db, author, post.id);
    await toggleLike(db, author, post.id);
    await addComment(db, member, post.id, "Harika");
    const [shown] = (await listPosts(db, member, { eventId: event.id, page: 1 })).posts;
    expect(shown).toMatchObject({ likes: 1, isLiked: true, tags: [expect.any(String)] });
    for (const action of [() => toggleLike(db, outsider, post.id), () => addComment(db, outsider, post.id, "x"), () => reportPost(db, outsider, post.id, "x")]) await expect(action()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(hideComment(db, author, shown.comments[0].id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await hideComment(db, organizer, shown.comments[0].id);
    expect((await listPosts(db, member, { eventId: event.id, page: 1 })).posts[0].comments).toEqual([]);
    await expect(createPost(db, author, event.id, { caption: null, albumId: null, visibility: "public", items: [{ token: await upload(author), altText: null, takenAt: new Date() }], userIds: [outsider.userId], teamIds: [] })).rejects.toMatchObject({ code: "INVALID_INPUT" });

    await reportPost(db, member, post.id, "Uygunsuz");
    await expect(reportPost(db, member, post.id, "Yine")).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await listReports(db, organizer, event.id)).toHaveLength(1);
    await expect(listReports(db, member, event.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await moderatePost(db, organizer, post.id, "rejected");
    expect(await listReports(db, organizer, event.id)).toEqual([]);
    expect(await findReadableFile(db, null, post.fileId)).toBeNull();
  });

  test("silinen paylaşımın dosyası depodan kalkar; arşivlenen etkinliğe paylaşım yapılmaz", async () => {
    const { admin, event, author, member, share, upload } = await gallery();
    const post = await share(author, "event_members");
    const [file] = await db.select().from(s.files).where(eq(s.files.id, post.fileId));
    await expect(deletePost(db, member, post.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await deletePost(db, author, post.id);
    await removeExpiredUploads(db, disk.storage);
    expect(await disk.storage.exists(file.storageKey)).toBe(false);
    const token = await upload(author);
    await setEventStatus(db, admin, event.id, "archived");
    await expect(createPost(db, author, event.id, { caption: null, albumId: null, visibility: "public", items: [{ token, altText: null, takenAt: new Date() }], userIds: [], teamIds: [] })).rejects.toMatchObject({ code: "ARCHIVED" });
  });
});

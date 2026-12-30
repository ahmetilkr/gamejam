import { and, asc, count, desc, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import type { Database } from "@/db/client";
import {
  albums, eventPhases, eventRoles, events, eventSettings, files, mediaComments, mediaItems, mediaLikes, mediaPosts, mediaReports, mediaTags, teams, users,
} from "@/db/schema";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, can, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";
import { claimUpload, releaseFile } from "../files/uploads";
import { notifyUsers } from "../notifications/notify";

export type MediaVisibility = (typeof mediaPosts.$inferSelect)["visibility"];
export const POSTS_PER_PAGE = 12;
export const MAX_ITEMS = 4;

const memberEvents = (actor: Actor | null) => [...new Set(actor?.roles.map((r) => r.eventId) ?? [])];
const moderatedEvents = (actor: Actor | null) => [...new Set(actor?.roles.filter((r) => r.role === "organizer").map((r) => r.eventId) ?? [])];
const inEvents = (ids: string[]): SQL => (ids.length ? inArray(mediaPosts.eventId, ids) : sql`false`);

/**
 * Kimin hangi paylaşımı göreceği tek yerde tanımlıdır; liste, dosya okuma ve etkileşim aynı koşulu kullanır.
 * Albüm paylaşımdan daha kapalıysa albümün görünürlüğü geçerlidir. Taslak veya özel etkinliğin medyası herkese açılmaz (24.12).
 */
function visibleTo(actor: Actor | null): SQL {
  if (actor?.isSystemAdmin) return sql`true`;
  const album = (allowed: string) => sql`(${mediaPosts.albumId} is null or exists (select 1 from albums a where a.id = ${mediaPosts.albumId} and a.visibility::text = any(string_to_array(${allowed}, ','))))`;
  const isPublic = sql`(${mediaPosts.visibility} = 'public' and ${album("public")} and ${events.status} <> 'draft' and ${events.visibility} <> 'private')`;
  const forMembers = sql`(${inEvents(memberEvents(actor))} and ${mediaPosts.visibility} <> 'private' and ${album("public,event_members")})`;
  return sql`(${inEvents(moderatedEvents(actor))} or ${actor ? eq(mediaPosts.authorId, actor.userId) : sql`false`} or (${mediaPosts.moderationStatus} = 'approved' and (${isPublic} or ${forMembers})))`;
}

const canModerate = (actor: Actor | null, eventId: string) => can(actor, "event.manage", { eventId });

async function requirePost(db: Database, actor: Actor, postId: string) {
  const [row] = await db.select({ post: mediaPosts }).from(mediaPosts).innerJoin(events, eq(events.id, mediaPosts.eventId)).where(and(eq(mediaPosts.id, postId), visibleTo(actor)));
  if (!row) throw new AppError("NOT_FOUND", "Paylaşım bulunamadı.");
  return row.post;
}
/** Beğeni, yorum ve bildirim yalnızca etkinliğin üyelerine açıktır. */
async function requireMemberPost(db: Database, actor: Actor, postId: string) {
  const post = await requirePost(db, actor, postId);
  authorize(actor, "event.view", { eventId: post.eventId });
  return post;
}

export async function createPost(db: Database, actor: Actor, eventId: string, input: {
  caption: string | null; albumId: string | null; visibility: MediaVisibility; items: { token: string; altText: string | null; takenAt: Date }[]; userIds: string[]; teamIds: string[];
}) {
  authorize(actor, "event.view", { eventId });
  if (!input.items.length) throw new AppError("INVALID_INPUT", "En az bir fotoğraf veya video ekle.");
  if (input.items.length > MAX_ITEMS) throw new AppError("INVALID_INPUT", `Bir paylaşımda en fazla ${MAX_ITEMS} dosya olur.`);
  return db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    if (input.albumId && !(await tx.$count(albums, and(eq(albums.id, input.albumId), eq(albums.eventId, eventId))))) throw new AppError("NOT_FOUND", "Albüm bulunamadı.");
    const [settings] = await tx.select({ requiresApproval: eventSettings.mediaRequiresApproval }).from(eventSettings).where(eq(eventSettings.eventId, eventId));
    const isApproved = canModerate(actor, eventId) || settings?.requiresApproval === false;
    const [post] = await tx.insert(mediaPosts).values({
      eventId, authorId: actor.userId, caption: input.caption, albumId: input.albumId, visibility: input.visibility, moderationStatus: isApproved ? "approved" : "pending",
    }).returning();
    for (const [position, item] of input.items.entries()) {
      const file = await claimUpload(tx, actor, { token: item.token, purpose: "media", eventId });
      await tx.insert(mediaItems).values({ postId: post.id, fileId: file.id, altText: item.altText, takenAt: item.takenAt, position });
    }
    const [userIds, teamIds] = [[...new Set(input.userIds)], [...new Set(input.teamIds)]];
    if (userIds.length) {
      const members = await tx.selectDistinct({ id: eventRoles.userId }).from(eventRoles).where(and(eq(eventRoles.eventId, eventId), isNull(eventRoles.revokedAt), inArray(eventRoles.userId, userIds)));
      if (members.length !== userIds.length) throw new AppError("INVALID_INPUT", "Yalnızca etkinlikteki kişiler etiketlenir.");
      await tx.insert(mediaTags).values(userIds.map((userId) => ({ postId: post.id, userId })));
    }
    if (teamIds.length) {
      if ((await tx.$count(teams, and(eq(teams.eventId, eventId), inArray(teams.id, teamIds)))) !== teamIds.length) throw new AppError("INVALID_INPUT", "Yalnızca etkinlikteki takımlar etiketlenir.");
      await tx.insert(mediaTags).values(teamIds.map((teamId) => ({ postId: post.id, teamId })));
    }
    if (isApproved) await notifyTagged(tx, post);
    return post;
  });
}

async function notifyTagged(tx: Parameters<Parameters<Database["transaction"]>[0]>[0], post: typeof mediaPosts.$inferSelect) {
  if (post.visibility === "private") return;
  const tagged = await tx.select({ id: mediaTags.userId }).from(mediaTags).where(eq(mediaTags.postId, post.id));
  await notifyUsers(tx, tagged.flatMap((t) => (t.id && t.id !== post.authorId ? [t.id] : [])), {
    type: "media", eventId: post.eventId, title: "Bir paylaşımda etiketlendin", body: post.caption?.slice(0, 200) ?? "", href: `/etkinlikler/${post.eventId}/medya`, key: `media.tag:${post.id}`,
  });
}

/** İlk ve son gün çekim zamanına bakar; paylaşımdaki dosyalardan birinin o arada çekilmiş olması yeter. */
const takenBetween = (from?: Date, to?: Date) => (from || to ? sql`exists (select 1 from media_items i where i.post_id = ${mediaPosts.id} and ${and(
  from ? sql`coalesce(i.taken_at, ${mediaPosts.createdAt}) >= ${from.toISOString()}::timestamptz` : undefined, to ? sql`coalesce(i.taken_at, ${mediaPosts.createdAt}) < ${to.toISOString()}::timestamptz` : undefined,
)})` : undefined);

export type MediaFilter = { eventId?: string; albumId?: string; from?: Date; to?: Date; status?: "pending" | "rejected"; page: number; listedOnly?: boolean; forWall?: boolean; perPage?: number };

/** Ziyaretçiye paylaşan kişinin adı, etiketlenen kişiler ve yorumlar dönmez; takımlar görünür. */
export async function listPosts(db: Database, actor: Actor | null, filter: MediaFilter) {
  const perPage = filter.perPage ?? POSTS_PER_PAGE;
  const where = and(
    visibleTo(actor), filter.eventId ? eq(mediaPosts.eventId, filter.eventId) : undefined, filter.albumId ? eq(mediaPosts.albumId, filter.albumId) : undefined,
    takenBetween(filter.from, filter.to),
    filter.status ? eq(mediaPosts.moderationStatus, filter.status) : undefined,
    // Genel galeride yalnızca listelenen etkinlikler ve onaylı paylaşımlar bulunur.
    filter.forWall ? and(eq(mediaPosts.moderationStatus, "approved"), sql`${mediaPosts.visibility} <> 'private'`, sql`(${mediaPosts.albumId} is null or ${albums.visibility} <> 'private')`) : undefined,
    filter.listedOnly ? and(eq(events.visibility, "public"), inArray(events.status, ["published", "archived"]), eq(mediaPosts.visibility, "public"), eq(mediaPosts.moderationStatus, "approved")) : undefined,
  );
  const [{ total }] = await db.select({ total: count() }).from(mediaPosts).innerJoin(events, eq(events.id, mediaPosts.eventId)).leftJoin(albums, eq(albums.id, mediaPosts.albumId)).where(where);
  const pageCount = Math.max(1, Math.ceil(total / perPage));
  const page = Math.min(Math.max(1, filter.page), pageCount);
  const rows = await db.select({ post: mediaPosts, author: users.fullName, eventName: events.name, eventSlug: events.slug, album: albums.title }).from(mediaPosts)
    .innerJoin(events, eq(events.id, mediaPosts.eventId)).innerJoin(users, eq(users.id, mediaPosts.authorId)).leftJoin(albums, eq(albums.id, mediaPosts.albumId))
    .where(where).orderBy(desc(mediaPosts.createdAt), desc(mediaPosts.id)).limit(perPage).offset((page - 1) * perPage);
  const ids = rows.map((r) => r.post.id);
  if (!ids.length) return { posts: [], total, page, pageCount };
  const [items, tags, likes, comments] = await Promise.all([
    db.select({ postId: mediaItems.postId, fileId: mediaItems.fileId, altText: mediaItems.altText, takenAt: mediaItems.takenAt, mimeType: files.mimeType }).from(mediaItems).innerJoin(files, eq(files.id, mediaItems.fileId)).where(inArray(mediaItems.postId, ids)).orderBy(asc(mediaItems.position)),
    db.select({ postId: mediaTags.postId, person: users.fullName, team: teams.name }).from(mediaTags).leftJoin(users, eq(users.id, mediaTags.userId)).leftJoin(teams, eq(teams.id, mediaTags.teamId)).where(inArray(mediaTags.postId, ids)),
    db.select({ postId: mediaLikes.postId, total: sql<number>`count(*)::int`, isLiked: sql<boolean>`coalesce(bool_or(${mediaLikes.userId} = ${actor?.userId ?? null}::uuid), false)` }).from(mediaLikes).where(inArray(mediaLikes.postId, ids)).groupBy(mediaLikes.postId),
    db.select({ id: mediaComments.id, postId: mediaComments.postId, authorId: mediaComments.authorId, author: users.fullName, body: mediaComments.body, createdAt: mediaComments.createdAt }).from(mediaComments)
      .innerJoin(users, eq(users.id, mediaComments.authorId)).where(and(inArray(mediaComments.postId, ids), isNull(mediaComments.hiddenAt))).orderBy(asc(mediaComments.createdAt)),
  ]);
  const posts = rows.map(({ post, author, ...rest }) => {
    const isMember = can(actor, "event.view", { eventId: post.eventId });
    const moderates = canModerate(actor, post.eventId);
    const isOwn = actor?.userId === post.authorId;
    const like = likes.find((l) => l.postId === post.id);
    return {
      ...rest, id: post.id, eventId: post.eventId, caption: post.caption, visibility: post.visibility, status: post.moderationStatus, createdAt: post.createdAt, isMember, isOwn, moderates,
      author: isMember || isOwn ? author : null, items: items.filter((i) => i.postId === post.id),
      tags: tags.filter((t) => t.postId === post.id).flatMap((t) => t.team ?? (isMember ? t.person ?? [] : [])),
      likes: like?.total ?? 0, isLiked: like?.isLiked ?? false,
      comments: isMember ? comments.filter((c) => c.postId === post.id).map((c) => ({ ...c, canHide: moderates || c.authorId === actor?.userId })) : [],
    };
  });
  return { posts, total, page, pageCount };
}
export type MediaPost = Awaited<ReturnType<typeof listPosts>>["posts"][number];

export async function canReadMediaFile(db: Database, actor: Actor | null, fileId: string) {
  const [row] = await db.select({ id: mediaPosts.id }).from(mediaItems).innerJoin(mediaPosts, eq(mediaPosts.id, mediaItems.postId)).innerJoin(events, eq(events.id, mediaPosts.eventId)).where(and(eq(mediaItems.fileId, fileId), visibleTo(actor)));
  return row !== undefined;
}

export async function toggleLike(db: Database, actor: Actor, postId: string) {
  const post = await requireMemberPost(db, actor, postId);
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, post.eventId);
    const removed = await tx.delete(mediaLikes).where(and(eq(mediaLikes.postId, postId), eq(mediaLikes.userId, actor.userId))).returning();
    if (!removed.length) await tx.insert(mediaLikes).values({ postId, userId: actor.userId }).onConflictDoNothing();
  });
}
export async function addComment(db: Database, actor: Actor, postId: string, body: string) {
  const post = await requireMemberPost(db, actor, postId);
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, post.eventId);
    const [comment] = await tx.insert(mediaComments).values({ postId, authorId: actor.userId, body }).returning();
    if (post.authorId !== actor.userId) await notifyUsers(tx, [post.authorId], { type: "media", eventId: post.eventId, title: "Paylaşımına yorum geldi", body: body.slice(0, 200), href: `/etkinlikler/${post.eventId}/medya`, key: `media.comment:${comment.id}` });
  });
}
/** Yorumu yazan veya organizatör gizler; kayıt silinmez. */
export async function hideComment(db: Database, actor: Actor, commentId: string) {
  const [row] = await db.select({ comment: mediaComments, eventId: mediaPosts.eventId }).from(mediaComments).innerJoin(mediaPosts, eq(mediaPosts.id, mediaComments.postId)).where(eq(mediaComments.id, commentId));
  if (!row || !(canModerate(actor, row.eventId) || row.comment.authorId === actor.userId)) throw new AppError("NOT_FOUND", "Yorum bulunamadı.");
  await db.transaction(async (tx) => {
    await tx.update(mediaComments).set({ hiddenAt: sql`now()` }).where(eq(mediaComments.id, commentId));
    await writeAudit(tx, { actorId: actor.userId, eventId: row.eventId, action: "media_comment.hidden", targetTable: "media_comments", targetId: commentId });
  });
}

export async function reportPost(db: Database, actor: Actor, postId: string, reason: string) {
  const post = await requireMemberPost(db, actor, postId);
  await db.transaction(async (tx) => {
    const [report] = await tx.insert(mediaReports).values({ postId, reporterId: actor.userId, reason }).onConflictDoNothing().returning();
    if (!report) throw new AppError("CONFLICT", "Bu paylaşımı zaten bildirdin.");
    const organizers = await tx.selectDistinct({ id: eventRoles.userId }).from(eventRoles).where(and(eq(eventRoles.eventId, post.eventId), eq(eventRoles.role, "organizer"), isNull(eventRoles.revokedAt)));
    await notifyUsers(tx, organizers.map((o) => o.id), { type: "media", eventId: post.eventId, title: "Bir paylaşım bildirildi", body: reason.slice(0, 200), href: `/etkinlikler/${post.eventId}/medya/denetim`, key: `media.report:${report.id}` });
  });
}

/** Onay veya ret; açık bildirimler aynı kararla kapanır (15.7). */
export async function moderatePost(db: Database, actor: Actor, postId: string, decision: "approved" | "rejected") {
  const post = await requirePost(db, actor, postId);
  authorize(actor, "event.manage", { eventId: post.eventId });
  await db.transaction(async (tx) => {
    await tx.update(mediaPosts).set({ moderationStatus: decision }).where(eq(mediaPosts.id, postId));
    await tx.update(mediaReports).set({ status: decision === "rejected" ? "accepted" : "dismissed" }).where(and(eq(mediaReports.postId, postId), eq(mediaReports.status, "open")));
    if (decision === "approved") await notifyTagged(tx, post);
    await writeAudit(tx, { actorId: actor.userId, eventId: post.eventId, action: `media.${decision}`, targetTable: "media_posts", targetId: postId });
  });
}

/** Paylaşan veya organizatör siler; dosyaları da depodan kalkar. */
export async function deletePost(db: Database, actor: Actor, postId: string) {
  const post = await requirePost(db, actor, postId);
  if (post.authorId !== actor.userId) authorize(actor, "event.manage", { eventId: post.eventId });
  await db.transaction(async (tx) => {
    const items = await tx.delete(mediaItems).where(eq(mediaItems.postId, postId)).returning({ fileId: mediaItems.fileId });
    for (const table of [mediaLikes, mediaComments, mediaTags, mediaReports] as const) await tx.delete(table).where(eq(table.postId, postId));
    await tx.delete(mediaPosts).where(eq(mediaPosts.id, postId));
    for (const { fileId } of items) await releaseFile(tx, fileId);
    await writeAudit(tx, { actorId: actor.userId, eventId: post.eventId, action: "media.deleted", targetTable: "media_posts", targetId: postId });
  });
}

export async function saveAlbum(db: Database, actor: Actor, eventId: string, albumId: string | null, input: { title: string; description: string | null; visibility: MediaVisibility }) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [saved] = albumId ? await tx.update(albums).set(input).where(and(eq(albums.id, albumId), eq(albums.eventId, eventId))).returning() : await tx.insert(albums).values({ eventId, createdBy: actor.userId, ...input }).returning();
    if (!saved) throw new AppError("NOT_FOUND", "Albüm bulunamadı.");
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "album.saved", targetTable: "albums", targetId: saved.id, changes: { visibility: input.visibility } });
  });
}
export async function listAlbums(db: Database, actor: Actor | null, eventId: string) {
  const allowed: MediaVisibility[] = canModerate(actor, eventId) ? ["public", "event_members", "private"] : can(actor, "event.view", { eventId }) ? ["public", "event_members"] : ["public"];
  return db.select().from(albums).where(and(eq(albums.eventId, eventId), inArray(albums.visibility, allowed))).orderBy(asc(albums.createdAt));
}

/** Etiketlenebilecek kişi ve takımlar; yalnızca üyelere döner. */
export async function listTaggable(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "event.view", { eventId });
  const [people, teamRows] = await Promise.all([
    db.selectDistinct({ id: users.id, fullName: users.fullName }).from(eventRoles).innerJoin(users, eq(users.id, eventRoles.userId)).where(and(eq(eventRoles.eventId, eventId), isNull(eventRoles.revokedAt))).orderBy(asc(users.fullName)),
    db.select({ id: teams.id, name: teams.name }).from(teams).where(eq(teams.eventId, eventId)).orderBy(asc(teams.name)),
  ]);
  return { people, teams: teamRows };
}

export async function listReports(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "event.manage", { eventId });
  return db.select({ id: mediaReports.id, postId: mediaPosts.id, caption: mediaPosts.caption, reason: mediaReports.reason, reporter: users.fullName, createdAt: mediaReports.createdAt,
    fileId: sql<string | null>`(select i.file_id from media_items i where i.post_id = ${mediaPosts.id} order by i.position limit 1)`,
  }).from(mediaReports).innerJoin(mediaPosts, eq(mediaPosts.id, mediaReports.postId)).innerJoin(users, eq(users.id, mediaReports.reporterId))
    .where(and(eq(mediaPosts.eventId, eventId), eq(mediaReports.status, "open"))).orderBy(asc(mediaReports.createdAt));
}

/** Genel galerinin süzgecindeki etkinlikler. */
export const listGalleryEvents = (db: Database) => db.selectDistinct({ id: events.id, slug: events.slug, name: events.name, year: events.year }).from(events)
  .innerJoin(mediaPosts, and(eq(mediaPosts.eventId, events.id), eq(mediaPosts.visibility, "public"), eq(mediaPosts.moderationStatus, "approved")))
  .where(and(eq(events.visibility, "public"), inArray(events.status, ["published", "archived"]))).orderBy(desc(events.year), asc(events.name));
/** Yarışma aşamasının başı ve sonu; galerideki sayaç bunu kullanır. */
export async function getJamPeriod(db: Database, eventId: string) {
  const [jam] = await db.select({ startsAt: eventPhases.startsAt, endsAt: eventPhases.endsAt }).from(eventPhases).where(and(eq(eventPhases.eventId, eventId), eq(eventPhases.type, "jam")));
  return jam ? { start: +jam.startsAt, end: +jam.endsAt } : null;
}

import { eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { applications, files, games, teams, trainingMaterials } from "@/db/schema";
import { writeAudit } from "../audit/audit-log";
import { can, isRestricted, type Actor } from "../auth/authorization";
import { canReadGameFile } from "../games/games";
import { canReadMediaFile } from "../media/media";
import type { FilePurpose } from "./policies";

export type StoredFile = typeof files.$inferSelect;
/** Özel dosyayı kimin açabileceği. Kuralı olmayan amaçtaki özel dosya kimseye açılmaz. */
type Reader = (db: Database, actor: Actor | null, file: StoredFile) => Promise<boolean>;
const readers: Partial<Record<FilePurpose, Reader>> = {
  /** Transkripti yalnızca etkinliğin organizatörleri ve başvurunun sahibi açar; organizatörün açışı kaydedilir. */
  transcript: async (db, actor, file) => {
    if (!actor || isRestricted(actor)) return false;
    const [application] = await db.select().from(applications).where(eq(applications.transcriptFileId, file.id));
    if (!application) return false;
    if (can(actor, "applications.review", { eventId: application.eventId })) {
      await writeAudit(db, { actorId: actor.userId, eventId: application.eventId, action: "transcript.viewed", targetTable: "applications", targetId: application.id });
      return true;
    }
    return application.emailVerifiedAt !== null && application.email.toLowerCase() === actor.email.toLowerCase();
  },
  media: (db, actor, file) => canReadMediaFile(db, actor, file.id),
  game_image: (db, actor, file) => canReadGameFile(db, actor, file.id),
  game_build: (db, actor, file) => canReadGameFile(db, actor, file.id),
  /** Takım logosu, etkinlikte rolü olana ve oyunu yayınlanmış takımda herkese açıktır. */
  team_logo: async (db, actor, file) => {
    const [team] = await db.select({ eventId: teams.eventId, status: games.status }).from(teams).leftJoin(games, eq(games.teamId, teams.id)).where(eq(teams.logoFileId, file.id));
    return team !== undefined && (team.status === "published" || can(actor, "event.view", { eventId: team.eventId }));
  },
  /** Bir eğitime eklenmiş materyali etkinlikte rolü olan herkes açar. */
  training_material: async (db, actor, file) => can(actor, "event.view", { eventId: file.eventId ?? "" })
    && (await db.$count(trainingMaterials, eq(trainingMaterials.fileId, file.id))) > 0,
};

/** Dosya yoksa da yetki yoksa da `null` döner; çağıran ikisine aynı yanıtı verir. */
export async function findReadableFile(db: Database, actor: Actor | null, fileId: string) {
  const [file] = await db.select().from(files).where(eq(files.id, fileId));
  if (!file || file.scanStatus !== "clean") return null;
  if (file.visibility === "public") return file;
  return (await readers[file.purpose]?.(db, actor, file)) ? file : null;
}

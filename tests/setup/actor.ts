import type { Database } from "@/db/client";
import type { Actor } from "@/modules/auth/authorization";
import { openSession } from "./auth-fixtures";

/** Kişinin yetkilerini veritabanından yeniden okur; yeni istek böyle başlar. */
export const getActorAgain = async (db: Database, actor: Actor) => (await openSession(db, actor.userId)).actor;

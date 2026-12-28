import { eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { users } from "@/db/schema";
import { writeAudit } from "../audit/audit-log";
import type { Actor } from "../auth/authorization";

// Kimin profili olduğu istemciden alınmaz; yalnızca oturumdaki kişi okunur ve değiştirilir.
export async function getOwnProfile(db: Database, actor: Actor) {
  const [profile] = await db.select({ fullName: users.fullName, email: users.email, phone: users.phone })
    .from(users).where(eq(users.id, actor.userId));
  return profile;
}

export async function updateOwnProfile(db: Database, actor: Actor, input: { fullName: string; phone: string | null }) {
  await db.transaction(async (tx) => {
    const [before] = await tx.select({ fullName: users.fullName, phone: users.phone }).from(users)
      .where(eq(users.id, actor.userId)).for("update");
    const fields = (["fullName", "phone"] as const).filter((key) => before[key] !== input[key]);
    if (!fields.length) return;
    await tx.update(users).set(input).where(eq(users.id, actor.userId));
    await writeAudit(tx, {
      actorId: actor.userId, action: "user.profile_updated", targetTable: "users", targetId: actor.userId, changes: { fields },
    });
  });
}

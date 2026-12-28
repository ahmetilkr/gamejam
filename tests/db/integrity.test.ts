import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import {
  createEvent, createParticipant, createTeam, createUser, FOREIGN_KEY, RESTRICT, violates,
} from "../setup/fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
afterAll(close);

describe("veri bütünlüğü", () => {
  it("başka etkinliğin katılımcısını takıma almaz", async () => {
    const [a, b] = [await createEvent(db), await createEvent(db)];
    const [team, outsider] = [await createTeam(db, a.id), await createParticipant(db, b.id)];
    await expect(db.insert(s.teamMembers).values({ eventId: a.id, teamId: team.id, participantId: outsider.id }))
      .rejects.toMatchObject(violates(FOREIGN_KEY, "team_members_participant_event_fk"));
  });

  it("denetim kaydını değiştirtmez ve sildirmez", async () => {
    const user = await createUser(db);
    const [log] = await db.insert(s.auditLogs)
      .values({ actorId: user.id, action: "test.created", targetTable: "users", targetId: user.id }).returning();
    await expect(db.update(s.auditLogs).set({ action: "x" }).where(eq(s.auditLogs.id, log.id)))
      .rejects.toMatchObject(violates(RESTRICT));
    await expect(db.delete(s.auditLogs).where(eq(s.auditLogs.id, log.id)))
      .rejects.toMatchObject(violates(RESTRICT));
  });

  it("her yabancı anahtarın ilk sütununda indeks vardır", async () => {
    const { rows } = await db.execute(sql`
      select c.conname from pg_constraint c
      where c.contype = 'f' and c.connamespace = 'public'::regnamespace
        and not exists (
          select 1 from pg_index i
          where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])`);
    expect(rows).toEqual([]);
  });
});

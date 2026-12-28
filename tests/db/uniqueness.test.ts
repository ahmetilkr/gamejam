import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import { resolveVoterIdentity } from "@/modules/voting/voter-identity";
import {
  applicationValues, createEvent, createGame, createParticipant, createSession, createTeam, createUser, UNIQUE, violates,
} from "../setup/fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
afterAll(close);

describe("mükerrer başvuru (26.01)", () => {
  it("aynı etkinlikte aynı öğrenci numarasını reddeder", async () => {
    const event = await createEvent(db);
    const first = await applicationValues(db, event.id);
    await db.insert(s.applications).values(first);
    await expect(db.insert(s.applications).values({ ...first, email: "baska@example.test" }))
      .rejects.toMatchObject(violates(UNIQUE, "applications_event_student_no_unique"));
  });

  it("aynı e-postayı harf büyüklüğü farklı olsa da reddeder", async () => {
    const event = await createEvent(db);
    const first = { ...(await applicationValues(db, event.id)), email: "ilk.aday@example.test" };
    await db.insert(s.applications).values(first);
    await expect(db.insert(s.applications).values({ ...first, studentNo: "SENTETIK-B", email: "ILK.ADAY@example.test" }))
      .rejects.toMatchObject(violates(UNIQUE, "applications_event_email_lower_unique"));
  });

  it("aynı kişinin başka etkinliğe başvurmasına izin verir", async () => {
    const [a, b] = [await createEvent(db), await createEvent(db)];
    const first = await applicationValues(db, a.id);
    await db.insert(s.applications).values(first);
    await expect(db.insert(s.applications).values({ ...first, eventId: b.id })).resolves.toBeDefined();
  });
});

describe("mükerrer yoklama (26.09)", () => {
  it("aynı oturumda ikinci kaydı, eş zamanlı gelse de reddeder", async () => {
    const event = await createEvent(db);
    const [session, participant] = [await createSession(db, event.id), await createParticipant(db, event.id)];
    const record = {
      eventId: event.id, sessionId: session.id, participantId: participant.id,
      status: "present", method: "qr",
    } as const;
    const results = await Promise.allSettled([1, 2, 3].map(() => db.insert(s.attendanceRecords).values(record)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of results) {
      if (r.status === "rejected") {
        expect(r.reason).toMatchObject(violates(UNIQUE, "attendance_records_session_participant_unique"));
      }
    }
  });
});

describe("halk oyu (26.24)", () => {
  it("etkinlikte ikinci oyu, başka oyuna verilse de reddeder", async () => {
    const event = await createEvent(db);
    const [a, b, user] = [await createGame(db, event.id), await createGame(db, event.id), await createUser(db)];
    const identity = resolveVoterIdentity({ userId: user.id }, { publicVoteRequiresLogin: true });
    await db.insert(s.publicVotes).values({ eventId: event.id, gameId: a.id, ...identity });
    await expect(db.insert(s.publicVotes).values({ eventId: event.id, gameId: b.id, ...identity }))
      .rejects.toMatchObject(violates(UNIQUE));
    expect(await db.$count(s.publicVotes, eq(s.publicVotes.eventId, event.id))).toBe(1);
  });

  it("girişsiz oylama açılırsa da aynı anahtarla ikinci oyu reddeder", async () => {
    const event = await createEvent(db);
    const game = await createGame(db, event.id);
    const identity = resolveVoterIdentity({ anonymousId: "cihaz-1" }, { publicVoteRequiresLogin: false });
    const vote = { eventId: event.id, gameId: game.id, ...identity };
    await db.insert(s.publicVotes).values(vote);
    await expect(db.insert(s.publicVotes).values(vote))
      .rejects.toMatchObject(violates(UNIQUE, "public_votes_event_voter_key_unique"));
  });
});

describe("takım üyeliği", () => {
  it("ikinci aktif üyeliği reddeder, ayrıldıktan sonra kabul eder", async () => {
    const event = await createEvent(db);
    const [a, b] = [await createTeam(db, event.id), await createTeam(db, event.id)];
    const participant = await createParticipant(db, event.id);
    const member = { eventId: event.id, participantId: participant.id };
    await db.insert(s.teamMembers).values({ ...member, teamId: a.id });
    await expect(db.insert(s.teamMembers).values({ ...member, teamId: b.id }))
      .rejects.toMatchObject(violates(UNIQUE, "team_members_one_active_per_participant"));

    await db.update(s.teamMembers).set({ leftAt: new Date(Date.now() + 1000) })
      .where(eq(s.teamMembers.participantId, participant.id));
    await expect(db.insert(s.teamMembers).values({ ...member, teamId: b.id })).resolves.toBeDefined();
  });
});

describe("oyun sürümü", () => {
  it("oyun başına ikinci kesin sürümü reddeder, kesin olmayana izin verir", async () => {
    const event = await createEvent(db);
    const [game, user] = [await createGame(db, event.id), await createUser(db)];
    const version = { gameId: game.id, url: "https://example.test/oyun", submittedBy: user.id };
    await db.insert(s.gameVersions).values({ ...version, versionNo: 1, isFinal: true });
    await expect(db.insert(s.gameVersions).values({ ...version, versionNo: 2, isFinal: true }))
      .rejects.toMatchObject(violates(UNIQUE, "game_versions_one_final_per_game"));
    await expect(db.insert(s.gameVersions).values({ ...version, versionNo: 2 })).resolves.toBeDefined();
  });
});

import type { Database } from "@/db/client";
import type { Env } from "@/env";
import { publishAnnouncement } from "../announcements/announcements";
import { expireInvitation, remindInvitation } from "../admissions/invitations";
import { storeGithubProfile } from "../applications/github";
import { remindUnverifiedApplicants } from "../applications/submission";
import { warnAbsentees } from "../attendance/attendance";
import { issueAutomatically } from "../certificates/certificates";
import { announceTopic, remindSubmissions } from "../jam/jam";
import { remindJury } from "../jury/evaluations";
import { announceResults } from "../jury/results";
import { remindSession } from "../trainings/program";
import type { JobHandlers } from "./queue";

export const createJobHandlers = (db: Database, env: Env): JobHandlers => ({
  "invitation.expire": ({ invitationId }) => expireInvitation(db, invitationId, env.APP_URL),
  "invitation.remind": ({ invitationId }) => remindInvitation(db, invitationId, env.APP_URL),
  "application.remind": ({ eventId }) => remindUnverifiedApplicants(db, eventId),
  "session.remind": ({ sessionId }) => remindSession(db, sessionId, env.APP_URL),
  "attendance.warn": ({ sessionId }) => warnAbsentees(db, sessionId, env.APP_URL),
  "topic.reveal": ({ eventId }) => announceTopic(db, eventId, env.APP_URL),
  "submission.remind": ({ eventId, hours }) => remindSubmissions(db, eventId, hours, env.APP_URL),
  "jury.remind": ({ eventId }) => remindJury(db, eventId, env.APP_URL),
  "results.announce": ({ eventId }) => announceResults(db, eventId, env.APP_URL),
  "announcement.publish": ({ announcementId }) => publishAnnouncement(db, announcementId, env.APP_URL),
  "certificates.issue": ({ eventId }) => issueAutomatically(db, eventId),
  "github.fetch": ({ applicationId }) => storeGithubProfile(db, { baseUrl: env.GITHUB_API_URL === "off" ? null : env.GITHUB_API_URL, token: env.GITHUB_TOKEN }, applicationId),
});

import type { Database } from "@/db/client";
import type { Env } from "@/env";
import { expireInvitation, remindInvitation } from "../admissions/invitations";
import { storeGithubProfile } from "../applications/github";
import { remindUnverifiedApplicants } from "../applications/submission";
import { warnAbsentees } from "../attendance/attendance";
import { remindSession } from "../trainings/program";
import type { JobHandlers } from "./queue";

export const createJobHandlers = (db: Database, env: Env): JobHandlers => ({
  "invitation.expire": ({ invitationId }) => expireInvitation(db, invitationId, env.APP_URL),
  "invitation.remind": ({ invitationId }) => remindInvitation(db, invitationId, env.APP_URL),
  "application.remind": ({ eventId }) => remindUnverifiedApplicants(db, eventId),
  "session.remind": ({ sessionId }) => remindSession(db, sessionId, env.APP_URL),
  "attendance.warn": ({ sessionId }) => warnAbsentees(db, sessionId, env.APP_URL),
  "github.fetch": ({ applicationId }) => storeGithubProfile(db, { baseUrl: env.GITHUB_API_URL === "off" ? null : env.GITHUB_API_URL, token: env.GITHUB_TOKEN }, applicationId),
});

import type { eventSettings } from "@/db/schema";
import { AppError } from "@/lib/errors";

type Policy = Pick<typeof eventSettings.$inferSelect, "publicVoteRequiresLogin">;
type Voter = { userId?: string; anonymousId?: string };

/**
 * Varsayım (a): kimin oy verebildiğine ve nasıl tanındığına karar veren tek yer.
 * Kişi başı tek oyu `public_votes` üzerindeki etkinlik + `voter_key` kısıtı sağlar.
 */
export function resolveVoterIdentity(voter: Voter, policy: Policy) {
  if (voter.userId) return { voterKey: `user:${voter.userId}`, voterUserId: voter.userId };
  if (policy.publicVoteRequiresLogin) throw new AppError("LOGIN_REQUIRED", "Oy vermek için giriş yapmalısın.");
  if (!voter.anonymousId) throw new AppError("INVALID_INPUT", "Oy veren tanınamadı.");
  return { voterKey: `anonymous:${voter.anonymousId}`, voterUserId: null };
}

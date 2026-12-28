import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { applications, githubSnapshots } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, type Actor } from "../auth/authorization";
import { enqueueJob } from "../jobs/queue";

export type GithubConfig = { baseUrl: string | null; token?: string };
export type GithubProfile = {
  login: string; followers: number; publicRepos: number; memberSince: string;
  languages: { name: string; count: number }[]; repos: { name: string; stars: number; language: string | null; updatedAt: string }[];
};

/** Yalnızca github.com profil adresinden kullanıcı adı çıkarılır; başka adrese istek yapılmaz. */
export function githubLogin(url: string | null) {
  if (!url || !URL.canParse(url)) return null;
  const { hostname, pathname } = new URL(url);
  const login = pathname.split("/")[1] ?? "";
  return ["github.com", "www.github.com"].includes(hostname) && /^[a-z\d](?:[a-z\d-]{0,38})$/i.test(login) ? login : null;
}

const userSchema = z.object({ login: z.string(), followers: z.number(), public_repos: z.number(), created_at: z.string() });
const reposSchema = z.array(z.object({ name: z.string(), stargazers_count: z.number(), language: z.string().nullable(), updated_at: z.string(), fork: z.boolean() }));

export async function fetchGithubProfile({ baseUrl, token }: GithubConfig, login: string): Promise<GithubProfile> {
  if (!baseUrl) throw new Error("GitHub kapalı");
  const get = async (path: string) => {
    const response = await fetch(new URL(path, baseUrl), {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "gamejam-yonetim", ...(token && { Authorization: `Bearer ${token}` }) },
      signal: AbortSignal.timeout(8000), redirect: "error",
    });
    if (!response.ok) throw new Error(`GitHub ${response.status}`);
    return response.json();
  };
  const user = userSchema.parse(await get(`/users/${login}`));
  const repos = reposSchema.parse(await get(`/users/${login}/repos?per_page=100&sort=updated`)).filter((r) => !r.fork);
  const languages = new Map<string, number>();
  for (const { language } of repos) if (language) languages.set(language, (languages.get(language) ?? 0) + 1);
  return {
    login: user.login, followers: user.followers, publicRepos: user.public_repos, memberSince: user.created_at,
    languages: [...languages].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 6),
    repos: repos.sort((a, b) => b.stargazers_count - a.stargazers_count).slice(0, 5).map((r) => ({ name: r.name, stars: r.stargazers_count, language: r.language, updatedAt: r.updated_at })),
  };
}

/** İstek arka planda yapılır; GitHub yavaş veya kapalıyken değerlendirme ekranı etkilenmez. */
export async function requestGithubProfile(db: Database, actor: Actor, applicationId: string) {
  const [row] = await db.select().from(applications).where(eq(applications.id, applicationId));
  if (!row) throw new AppError("NOT_FOUND", "Başvuru bulunamadı.");
  authorize(actor, "applications.review", { eventId: row.eventId });
  if (!githubLogin(row.githubUrl)) throw new AppError("INVALID_INPUT", "Başvuruda geçerli bir GitHub profil adresi yok.");
  await enqueueJob(db, "github.fetch", { applicationId }, { key: `github.fetch:${applicationId}:${crypto.randomUUID()}` });
  await writeAudit(db, { actorId: actor.userId, eventId: row.eventId, action: "application.github_requested", targetTable: "applications", targetId: applicationId });
}

/** Hata da kaydedilir: ekranda "alınamadı" görünür, puanlama elle sürer (26.21). */
export async function storeGithubProfile(db: Database, config: GithubConfig, applicationId: string) {
  const [row] = await db.select().from(applications).where(eq(applications.id, applicationId));
  const login = githubLogin(row?.githubUrl ?? null);
  if (!login) return;
  const data = await fetchGithubProfile(config, login).catch(() => null);
  await db.insert(githubSnapshots).values({ applicationId, data, status: data ? "ok" : "failed", fetchedAt: new Date() });
}

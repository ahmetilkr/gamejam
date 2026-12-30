import { readdirSync, readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import { and, eq, isNotNull, ne, sql } from "drizzle-orm";
import * as s from "@/db/schema";
import { createLocalStorage } from "@/modules/files/storage";
import { createDemoEvents, DEMO_SLUGS } from "../../scripts/demo-events.mjs";
import { adminActor, openEvent } from "../setup/application-fixtures";
import { createDepartment } from "../setup/fixtures";
import { openTestDatabase } from "../setup/test-database";
import { accountEmail, phoneOptions, signIn } from "./support";

const { db, close } = openTestDatabase();
test.afterAll(close);
test.describe.configure({ mode: "serial" });

const APP = "src/app";
/** Bütün sayfa adresleri dosya yapısından okunur; yeni eklenen sayfa kendiliğinden denetime girer. */
const routes = readdirSync(APP, { recursive: true, encoding: "utf8" }).map((f) => f.replaceAll("\\", "/")).filter((f) => /(^|\/)(page\.tsx|route\.ts)$/.test(f))
  .map((f) => ({ isMember: f.startsWith("(uygulama)/"), path: `/${f.replace(/\/?(page\.tsx|route\.ts)$/, "").replace(/\([^)]+\)\/?/g, "")}` }));
const params: Record<string, string> = {};
const QUERY: Record<string, string> = { "raporlar/disa-aktar": "?tur=csv&rapor=teslim", "karsilastirma/disa-aktar": "?tur=csv", "sertifikalar/onizleme": "?tur=participation" };
const fill = (path: string) => path.replace(/\[(\w+)\]/g, (_, key: string) => params[key]) + (Object.entries(QUERY).find(([end]) => path.endsWith(end))?.[1] ?? "");

test.beforeAll(async () => {
  const id = async (key: Parameters<typeof accountEmail>[0]) => (await db.select().from(s.users).where(eq(s.users.email, accountEmail(key))))[0].id;
  const staff = { admin: await id("admin"), organizer: await id("organizator"), organizer2: (await adminActor(db)).userId, instructor: await id("egitmen"), assistant: await id("tasarimci"), jury: await id("juri"), participant: await id("katilimci") };
  const departments: string[] = [];
  for (let i = 0; i < 5; i++) departments.push((await createDepartment(db)).id);
  // Örnek etkinlikler ortaktır; aynı anda başlayan tarayıcılar sırayla kurar.
  const ids = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(76001)`);
    return createDemoEvents(db, createLocalStorage(process.env.E2E_STORAGE!), staff, departments);
  });
  // Etkinlik önceki çalıştırmadan kaldıysa bu çalıştırmanın hesapları da rol alır.
  for (const [key, role] of [["organizer", "organizer"], ["instructor", "instructor"], ["assistant", "assistant_instructor"], ["jury", "jury"], ["participant", "participant"]] as const) {
    await db.insert(s.eventRoles).values({ eventId: ids.running, userId: staff[key], role }).onConflictDoNothing();
  }
  // Arşivdeki belge organizatöre açık, sahibi olmayan katılımcıya kapalı olmalıdır.
  await db.insert(s.eventRoles).values({ eventId: ids.archived, userId: staff.organizer, role: "organizer" }).onConflictDoNothing();
  await db.insert(s.certificateTemplates).values({ eventId: ids.running, type: "participation", design: { title: "Katılım Belgesi", body: "{{ad}}", signerName: "", signerTitle: "" } }).onConflictDoNothing();
  await db.insert(s.participants).values({ eventId: ids.running, userId: staff.participant, category: "programmer" }).onConflictDoNothing();
  const [participant] = await db.select().from(s.participants).where(and(eq(s.participants.eventId, ids.running), eq(s.participants.userId, staff.participant)));
  const [training] = await db.select().from(s.trainings).where(and(eq(s.trainings.eventId, ids.running), eq(s.trainings.title, "Oyun motoruna giriş")));
  await db.insert(s.trainingStaff).values([{ trainingId: training.id, userId: staff.instructor, role: "instructor" }, { trainingId: training.id, userId: staff.assistant, role: "assistant_instructor" }]).onConflictDoNothing();
  const [game] = await db.select().from(s.games).where(eq(s.games.slug, "demo-kis-1"));
  await db.insert(s.teamMembers).values({ eventId: ids.running, teamId: game.teamId, participantId: participant.id }).onConflictDoNothing();
  const [application] = await db.select().from(s.applications).where(eq(s.applications.eventId, ids.running)).limit(1);
  const [session] = await db.select().from(s.trainingSessions).where(eq(s.trainingSessions.trainingId, training.id)).limit(1);
  const [file] = await db.select().from(s.gameVersions).where(and(eq(s.gameVersions.gameId, game.id), isNotNull(s.gameVersions.fileId)));
  const [certificate] = await db.select().from(s.certificates).where(and(eq(s.certificates.eventId, ids.archived), ne(s.certificates.userId, staff.participant), ne(s.certificates.userId, staff.organizer))).limit(1);
  Object.assign(params, {
    eventId: ids.running, applicationId: application.id, trainingId: training.id, sessionId: session.id, teamId: game.teamId, gameId: game.id, fileId: file.fileId, certificateId: certificate.id, code: certificate.certificateNo, token: "gecersiz", slug: DEMO_SLUGS.archived,
  });
});

const KEYS = { yonetici: "admin", organizator: "organizator", egitmen: "egitmen", "yardimci-egitmen": "tasarimci", juri: "juri", katilimci: "katilimci", "rolu-olmayan": "izleyici" } as const;
/** Yönlendirme izlenmez: 200 açık, 404 kapalı, 307 girişe gönderildi. */
const status = async (request: APIRequestContext, path: string) => (await request.get(path, { maxRedirects: 0 })).status();

test("her rol yalnızca yetki matrisindeki adresleri açar (22.9, 23.4)", async ({ browser }) => {
  test.setTimeout(120_000);
  const targets = routes.filter((r) => (r.isMember || r.path.startsWith("/api/")) && r.path !== "/api/dosyalar");
  const matrix: Record<string, string[]> = Object.fromEntries(targets.map((t) => [t.path, []]));
  // İstek sınırı adres başınadır; her rol ayrı adresten geliyormuş gibi davranır.
  const from = (n: number) => browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": `10.99.${Date.now() % 250}.${n}` } });
  await Promise.all(Object.entries(KEYS).map(async ([role, key], n) => {
    const page = await (await from(n + 1)).newPage();
    await signIn(page, key);
    for (const { path } of targets) {
      const code = await status(page.request, fill(path));
      expect([200, 307, 400, 404], `${role} ${path}`).toContain(code);
      if (code !== 404) matrix[path].push(role);
    }
  }));
  const visitor = await from(100);
  for (const { path, isMember } of targets) {
    const code = await status(visitor.request, fill(path));
    expect(isMember ? [307, 404] : [404], `ziyaretçi ${path}`).toContain(code);
  }
  // Dışa aktarma dakikada 60 istekle sınırlıdır (23.7).
  const flood = await from(200);
  const codes = await Promise.all(Array.from({ length: 65 }, () => status(flood.request, "/karsilastirma/disa-aktar?tur=csv")));
  expect(codes.filter((c) => c === 429).length).toBeGreaterThan(0);
  const order = Object.keys(KEYS);
  const actual = Object.fromEntries(Object.entries(matrix).sort(([a], [b]) => a.localeCompare(b)).map(([path, roles]) => [path, roles.sort((a, b) => order.indexOf(a) - order.indexOf(b))]));
  if (process.env.UPDATE_MATRIX === "1") (await import("node:fs")).writeFileSync("tests/e2e/access-matrix.json", `${JSON.stringify(actual, null, 1).replace(/\[\s+([^\]]*?)\s+\]/g, (_, list: string) => `[${list.replace(/\s+/g, " ")}]`)}\n`);
  expect(actual).toEqual(JSON.parse(readFileSync("tests/e2e/access-matrix.json", "utf8")));
});

/** Erişilebilirlik, taşma ve konsol hataları; konsol, içerik ilkesinin engellediği betikleri de yazar. */
async function inspect(page: Page, paths: string[]) {
  const problems: string[] = [];
  page.on("console", (m) => { 
    // Listelerde, dosyaları silinmiş başka test etkinliklerinin görselleri de vardır.
    if (m.type() === "error" && !(m.location().url.includes("/api/dosyalar/") && /404/.test(m.text()))) problems.push(`${new URL(page.url()).pathname}: konsol: ${m.text().slice(0, 300)}`); });
  page.on("pageerror", (e) => problems.push(`${new URL(page.url()).pathname}: ${e.message.slice(0, 200)}`));
  for (const path of paths) {
    const response = await page.goto(path);
    expect(response!.status(), path).toBe(200);
    expect(response!.headers()["content-security-policy"], path).toContain("'nonce-");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 0) problems.push(`${path}: ${overflow} piksel yatay taşma`);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).exclude("iframe").analyze();
    for (const v of violations) problems.push(`${path}: ${v.id}: ${v.nodes.slice(0, 2).map((n) => n.html.slice(0, 140)).join(" | ")}`);
  }
  return problems;
}
async function open(browser: Browser, colorScheme: "light" | "dark", isMobile: boolean) {
  const context = await browser.newContext(isMobile ? phoneOptions(browser) : { viewport: { width: 1280, height: 800 } });
  await context.addCookies([{ name: "gorunum", value: colorScheme, url: test.info().project.use.baseURL! }]);
  return context.newPage();
}
const publicPaths = () => routes.filter((r) => !r.isMember && !r.path.startsWith("/api/") && !/gelistirme|takvim\.ics|basvurum|\/basvur$|sifre-belirle/.test(r.path)).map((r) => fill(r.path)).concat(`/etkinlik/${DEMO_SLUGS.open}`, `/etkinlik/${DEMO_SLUGS.open}/basvur`, `/etkinlik/${DEMO_SLUGS.running}`, "/oyun/demo-guz-1").filter((p) => p !== `/oyun/${DEMO_SLUGS.archived}`);

test("bütün sayfalar telefonda ve masaüstünde, açık ve koyu görünümde erişilebilirlik denetiminden geçer", async ({ browser }) => {
  test.setTimeout(240_000);
  const matrix = JSON.parse(readFileSync("tests/e2e/access-matrix.json", "utf8")) as Record<string, string[]>;
  const pagesOf = (role: string) => Object.entries(matrix).filter(([path, roles]) => roles.includes(role) && !/disa-aktar|onizleme|^\/api|\[token\]|^\/sifre-degistir/.test(path)).map(([path]) => fill(path));
  const run = async (key: Parameters<typeof signIn>[1] | null, paths: string[], scheme: "light" | "dark", isMobile: boolean) => {
    const page = await open(browser, scheme, isMobile);
    if (key) await signIn(page, key);
    return (await inspect(page, paths)).map((p) => `[${key ?? "ziyaretçi"}, ${scheme}, ${isMobile ? "telefon" : "masaüstü"}] ${p}`);
  };
  const jury = pagesOf("juri").filter((p) => !pagesOf("organizator").includes(p) || p === `/etkinlikler/${params.eventId}`);
  const participant = pagesOf("katilimci").filter((p) => /takimlar|girdiler|devam|panel|medya|egitimler|oyun/.test(p) || p === `/etkinlikler/${params.eventId}`);
  const problems = (await Promise.all([
    run(null, publicPaths(), "light", true), run(null, publicPaths(), "dark", false),
    run("organizator", pagesOf("organizator"), "light", true), run("organizator", pagesOf("organizator"), "dark", false),
    run("juri", jury, "dark", true), run("katilimci", participant, "light", true),
    run("admin", pagesOf("yonetici").filter((p) => p.startsWith("/yonetim")), "light", true),
  ])).flat();
  expect(problems).toEqual([]);
});

test("başvuru yalnızca klavyeyle doldurulabilir, içeriğe geç bağlantısı ve görünüm seçimi çalışır", async ({ page, browserName }) => {
  await page.goto("/giris");
  await page.getByLabel("E-posta").focus();
  await page.keyboard.type(accountEmail("katilimci"));
  await page.keyboard.press("Tab");
  await page.keyboard.type(process.env.E2E_PASSWORD!);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/panel/);
  // Safari, kendi ayarı açılmadıkça Tab ile bağlantılara gitmez; bu motorda bağlantı doğrudan odaklanır.
  if (browserName === "webkit") await page.getByRole("link", { name: "İçeriğe geç" }).focus();
  else await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "İçeriğe geç" })).toBeFocused();
  await page.goto("/profil");
  await page.getByLabel("Görünüm", { exact: true }).selectOption("dark");
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const dark = await background();
  await page.reload();
  expect(await background()).toBe(dark);
  await page.getByLabel("Görünüm", { exact: true }).selectOption("light");
  expect(await background()).not.toBe(dark);
});

test("sayfaya yazılan HTML metin olarak görünür, betik çalışmaz (23.2)", async ({ page }) => {
  const { id } = await openEvent(db, await adminActor(db));
  const attack = "<img src=x onerror=\"document.title='ele gecirildi'\"><script>document.title='ele gecirildi'</script>";
  const [event] = await db.update(s.events).set({ description: attack }).where(eq(s.events.id, id)).returning();
  await page.goto(`/etkinlik/${event.slug}`);
  await expect(page.getByText("<img src=x")).toBeVisible();
  expect(await page.title()).not.toContain("ele gecirildi");
  // Bir açık bulunsa bile ilke, sonradan eklenen satır içi betiği durdurur.
  await page.evaluate(() => { const div = document.createElement("div"); div.innerHTML = "<img src=x onerror=\"document.title='ele gecirildi'\">"; document.body.append(div); });
  await page.waitForTimeout(300);
  expect(await page.title()).not.toContain("ele gecirildi");
});

test("başka siteden gelen yazma isteği oturum açıkken bile reddedilir, dosya kaydedilmez", async ({ page, baseURL }) => {
  await signIn(page, "organizator");
  const url = `/api/dosyalar?amac=sponsor_logo&etkinlik=${params.eventId}&ad=logo.png`;
  const [organizer] = await db.select().from(s.users).where(eq(s.users.email, accountEmail("organizator")));
  const count = () => db.$count(s.files, and(eq(s.files.uploadedBy, organizer.id), eq(s.files.originalName, "logo.png")));
  const before = await count();
  const send = async (headers: Record<string, string>) => (await page.request.post(url, { headers, data: Buffer.from("x") })).status();
  expect(await send({ origin: "https://kotu.example.test" })).toBe(403);
  expect(await send({ origin: baseURL!, "sec-fetch-site": "cross-site" })).toBe(403);
  expect(await send({})).toBe(403); // kaynağını belirtmeyen istek de reddedilir
  expect(await send({ origin: baseURL! })).toBe(422); // aynı siteden gelen, yalnızca içeriği yüzünden reddedilir
  expect(await count()).toBe(before);
});

test("sayfa geç gelirse tıklamadan sonra ilerleme çubuğu görünür, sayfa gelince kalkar", async ({ page }) => {
  await signIn(page, "katilimci");
  let release = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route(/\/profil/, async (route) => { await gate; await route.continue(); });
  await page.getByRole("link", { name: "Profil" }).click();
  await expect(page.getByTestId("gecis-cubugu")).toBeAttached();
  release();
  await expect(page.getByRole("heading", { level: 2, name: "Bilgilerin" })).toBeVisible();
  await expect(page.getByTestId("gecis-cubugu")).toHaveCount(0);
});

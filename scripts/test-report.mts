import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// Bütün denetimleri çalıştırıp docs/test-raporu.md dosyasını yeniden yazar (25.32). Bir denetim başarısızsa rapor bunu gösterir ve 1 ile çıkar.
const unitFile = path.join(tmpdir(), "gamejam-vitest.json");
const browserFile = path.join(tmpdir(), "gamejam-playwright.json");
const run = (name: string, command: string, env: Record<string, string> = {}) => new Promise<{ name: string; command: string; ok: boolean; seconds: number }>((resolve) => {
  const start = Date.now();
  let output = "";
  const child = spawn(command, { shell: true, env: { ...process.env, ...env } });
  child.stdout.on("data", (d) => { output += d; });
  child.stderr.on("data", (d) => { output += d; });
  child.on("close", (code) => {
    console.log(`${code === 0 ? "geçti" : "KALDI"}: ${name}`);
    if (code !== 0) console.log(output.slice(-6000));
    resolve({ name, command, ok: code === 0, seconds: Math.round((Date.now() - start) / 1000) });
  });
});

// Tarayıcı testleri aynı veritabanını kullandığı için diğerlerinden sonra çalışır.
const checks = await Promise.all([
  run("Birim ve veritabanı testleri", `npx vitest run --reporter=json --outputFile="${unitFile}"`),
  run("Tip denetimi", "npm run typecheck"), run("Lint", "npm run lint"), run("Bağımlılık güvenlik denetimi (yayına giden paketler)", "npm audit --omit=dev"),
]);
checks.push(await run("Tarayıcı testleri (üretim derlemesiyle)", "npx playwright test --trace off --reporter=json", { PLAYWRIGHT_JSON_OUTPUT_NAME: browserFile }));

type UnitReport = { numTotalTests: number; numPassedTests: number; testResults: { name: string; assertionResults: { title: string; fullName: string; status: string; duration?: number }[] }[] };
type Suite = { title: string; file?: string; specs?: { title: string; tests: { status: string; results: { duration: number }[] }[] }[]; suites?: Suite[] };
const unit = JSON.parse(readFileSync(unitFile, "utf8")) as UnitReport;
const browser = (JSON.parse(readFileSync(browserFile, "utf8")) as { suites: Suite[] }).suites;
const specs = (suite: Suite): { title: string; ok: boolean; ms: number }[] => [...(suite.specs ?? []).map((x) => ({ title: x.title, ok: x.tests.every((t) => t.status === "expected"), ms: x.tests[0]?.results.at(-1)?.duration ?? 0 })), ...(suite.suites ?? []).flatMap(specs)];
const relative = (file: string) => path.relative(process.cwd(), file).replaceAll("\\", "/");
const cell = (text: string) => text.replaceAll("|", "\\|");
const browserTests = browser.map((x) => ({ file: `tests/e2e/${x.file ?? x.title}`, tests: specs(x) }));
const total = browserTests.flatMap((x) => x.tests);
const lines = [
  "# Test raporu", "", "Bu dosyayı `npm run test:report` üretir; elle değiştirme. Test verisinin tamamı sentetiktir.", "",
  `Son çalıştırma: ${new Date().toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" })}, Node ${process.version}, ${process.platform}`, "",
  "| Denetim | Komut | Sonuç | Süre |", "|---|---|---|---|",
  ...checks.map((c) => `| ${c.name} | \`${c.command.replace(/ --outputFile=.*| --reporter=json/g, "")}\` | ${c.ok ? "Geçti" : "**Kaldı**"} | ${c.seconds} sn |`), "",
  `Birim ve veritabanı testleri: ${unit.numPassedTests}/${unit.numTotalTests}. Tarayıcı testleri: ${total.filter((t) => t.ok).length}/${total.length}.`, "",
  "Parantez içindeki numaralar `agent.md` maddeleridir. Performans ölçümü ayrı dosyadadır: [performans raporu](performans-raporu.md).", "",
  "## Birim ve veritabanı testleri", "",
  ...unit.testResults.sort((a, b) => a.name.localeCompare(b.name)).flatMap((f) => [`### ${relative(f.name)}`, "", "| Test | Sonuç |", "|---|---|", ...f.assertionResults.map((t) => `| ${cell(t.fullName)} | ${t.status === "passed" ? "Geçti" : `**${t.status}**`} |`), ""]),
  "## Tarayıcı testleri", "",
  ...browserTests.flatMap((f) => [`### ${f.file}`, "", "| Test | Sonuç | Süre |", "|---|---|---|", ...f.tests.map((t) => `| ${cell(t.title)} | ${t.ok ? "Geçti" : "**Geçmedi veya çalışmadı**"} | ${(t.ms / 1000).toFixed(1)} sn |`), ""]),
];
writeFileSync("docs/test-raporu.md", lines.join("\n"));
console.log(`Rapor yazıldı. Birim ve veritabanı ${unit.numPassedTests}/${unit.numTotalTests}, tarayıcı ${total.filter((t) => t.ok).length}/${total.length}.`);
process.exit(checks.every((c) => c.ok) ? 0 : 1);

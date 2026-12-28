import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** E-postalardaki bağlantıların kökü. Host başlığından üretilmez; başlık istemciden gelir. */
  APP_URL: z.url({ protocol: /^https?$/ }),
  /** Yüklenen dosyaların klasörü. `public` dışındadır; dosyalar yalnızca yetki denetleyen yoldan okunur. */
  STORAGE_DIR: z.string().min(1).default("./storage"),
  /** HTML5 oyunların çalıştığı ayrı köken. Yerelde ana bilgisayar adı da farklıdır; çerezler paylaşılmaz. */
  GAMES_URL: z.url({ protocol: /^https?$/ }).default("http://127.0.0.1:3001"),
  /** Oyun adreslerinin imza anahtarı. */
  GAMES_SECRET: z.string().min(32),
  /** Boşsa e-posta dışarı gitmez, depo klasörüne dosya olarak yazılır. Örnek: smtps://kullanici:sifre@sunucu:465 */
  SMTP_URL: z.url({ protocol: /^smtps?$/ }).optional(),
  EMAIL_FROM: z.string().min(3).optional(),
  /** `off` yazılırsa GitHub'a hiç istek gitmez; değerlendirme elle sürer. */
  GITHUB_API_URL: z.union([z.literal("off"), z.url({ protocol: /^https?$/ })]).default("https://api.github.com"),
  GITHUB_TOKEN: z.string().min(1).optional(),
  /** Yüklenen dosyayı tarayan antivirüs. `off` iken yalnızca tür ve yapı denetimi yapılır. */
  MALWARE_SCANNER: z.enum(["off", "defender", "clamav"]).default("off"),
  /** Bir adresten dakikada kabul edilen okuma isteği; yazılmazsa `request-limit.ts` içindeki değer. */
  READS_PER_MINUTE: z.coerce.number().int().positive().optional(),
});

export type Env = z.infer<typeof envSchema>;

/** Hata iletisi yalnızca değişken adlarını içerir; değerler (şifreler) hiçbir zaman yazılmaz. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;
  const names = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))];
  throw new Error(`Eksik veya geçersiz ortam değişkeni: ${names.join(", ")}. Örnek için .env.example dosyasına bak.`);
}

let cached: Env | undefined;
export const getEnv = (): Env => (cached ??= parseEnv(process.env));

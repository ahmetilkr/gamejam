import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** E-postalardaki bağlantıların kökü. Host başlığından üretilmez; başlık istemciden gelir. */
  APP_URL: z.url({ protocol: /^https?$/ }),
  /** Yüklenen dosyaların klasörü. `public` dışındadır; dosyalar yalnızca yetki denetleyen yoldan okunur. */
  STORAGE_DIR: z.string().min(1).default("./storage"),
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

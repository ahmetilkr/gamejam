import type { Database } from "@/db/client";
import type { files } from "@/db/schema";
import { assertApplicationOpen } from "../applications/application-period";
import { can, type Actor } from "../auth/authorization";
import { IMAGE_KINDS, type FileKind } from "./inspect";

export type FilePurpose = (typeof files.$inferSelect)["purpose"];
const MB = 1024 * 1024;

type Policy = {
  kinds: readonly FileKind[];
  maxBytes: number;
  /** `public` dosyayı adresi bilen herkes açar; `private` dosyada okuma anında yetki denetlenir. */
  visibility: "public" | "private";
  allowsPrograms?: boolean;
  canUpload: (actor: Actor | null, eventId: string) => boolean;
  /** Süre gibi veritabanına bakılan ek koşul. */
  assertOpen?: (db: Database, eventId: string) => Promise<unknown>;
};
const eventManager: Policy["canUpload"] = (actor, eventId) => can(actor, "event.manage", { eventId });
const image = { kinds: IMAGE_KINDS, maxBytes: 10 * MB } as const;

/** Burada yazmayan amaç için yükleme yapılamaz. */
export const FILE_POLICIES: Partial<Record<FilePurpose, Policy>> = {
  /** Aday giriş yapmadan yükler; yalnızca başvuru süresi içinde. */
  transcript: { kinds: ["pdf"], maxBytes: 10 * MB, visibility: "private", canUpload: () => true, assertOpen: assertApplicationOpen },
  training_material: {
    kinds: ["pdf", "office", "zip", "text", "mp4", "webm", ...IMAGE_KINDS], maxBytes: 200 * MB, visibility: "private",
    canUpload: (actor, eventId) => can(actor, "training.manage", { eventId }) || can(actor, "training.teach", { eventId }),
  },
  team_logo: { ...image, visibility: "private", canUpload: (actor, eventId) => can(actor, "competition.manage", { eventId }) || can(actor, "event.participate", { eventId }) },
  game_image: { ...image, visibility: "private", canUpload: (actor, eventId) => can(actor, "event.participate", { eventId }) },
  /** Oyunun Windows sürümü program içerebilir; arşiv yapısı denetlenir, içindeki program denetlenmez. */
  game_build: { kinds: ["zip"], maxBytes: 500 * MB, visibility: "private", allowsPrograms: true, canUpload: (actor, eventId) => can(actor, "event.participate", { eventId }) },
  sponsor_logo: { ...image, visibility: "public", canUpload: eventManager },
  media: { kinds: ["mp4", "webm", ...IMAGE_KINDS], maxBytes: 200 * MB, visibility: "private", canUpload: (actor, eventId) => can(actor, "event.view", { eventId }) },
  theme_image: { ...image, visibility: "public", canUpload: eventManager },
};

/** Bir etkinliğin bütün dosyalarının toplam sınırı. */
export const EVENT_STORAGE_LIMIT = 5 * 1024 * MB;
/** Bir kişinin henüz bir kayda bağlamadığı dosya sayısı sınırı. */
export const MAX_UNCLAIMED_FILES = 20;
export const CLAIM_HOURS = 2;

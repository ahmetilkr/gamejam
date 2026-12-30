import type { CharacterId } from "../arcade/characters";

/** `images/yuruyenler.png` içindeki satır sırası; her satırda dört duruş, dört yürüyüş karesi vardır. */
export const WALKERS: CharacterId[] = ["kabarik-sac", "pembe-sac", "yesil-sac", "gozluk", "sakal", "turkuaz-sac", "kasket", "kulaklik", "bere", "beyaz-sac"];
/** Karede başın ortası (x) ve tepesi (y), `WALKERS` sırasıyla. Üst çubuktaki kutu karakteri buna göre ortalar. */
export const HEADS = [[37, 11], [26, 17], [37, 13], [26, 17], [37, 18], [26, 16], [37, 16], [26, 16], [26, 14], [37, 13]] as const;
export const WALKER_COOKIE = "karakter";

/** Seçim yapmamış kişiye kimliğinden bir karakter düşer; böylece hiçbir rolün varsayılan bir yüzü olmaz. */
export function readWalker(value: string | undefined, userId: string): CharacterId {
  const sum = [...userId].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return WALKERS.find((id) => id === value) ?? WALKERS[sum % WALKERS.length];
}

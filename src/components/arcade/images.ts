import redCar from "./images/arac-kirmizi.png";
import yellowCar from "./images/arac-sari.png";
import bere from "./images/dovuscu/bere.png";
import beyazSac from "./images/dovuscu/beyaz-sac.png";
import gozluk from "./images/dovuscu/gozluk.png";
import kabarikSac from "./images/dovuscu/kabarik-sac.png";
import kasket from "./images/dovuscu/kasket.png";
import kulaklik from "./images/dovuscu/kulaklik.png";
import pembeSac from "./images/dovuscu/pembe-sac.png";
import sakal from "./images/dovuscu/sakal.png";
import turkuazSac from "./images/dovuscu/turkuaz-sac.png";
import yesilSac from "./images/dovuscu/yesil-sac.png";
import nightSky from "./images/gece-gogu.png";
import fence from "./images/korkuluk.png";
import hydrant from "./images/musluk.png";
import city from "./images/sehir.png";
import barrel from "./images/varil.png";
import skyline from "./images/yakin-binalar.png";
import ground from "./images/zemin.png";
import type { CharacterId } from "./characters";

// Çizimler Luis Zuno (ansimuz), CC0. Kaynak adresleri: docs/gorsel-kaynaklari.md
/** Bütün dövüşçüler sağa bakar; kare 96x63 pikseldir. */
export const FIGHTER_SHEETS: Record<CharacterId, { src: string }> = {
  bere, "beyaz-sac": beyazSac, gozluk, "kabarik-sac": kabarikSac, kasket, kulaklik, "pembe-sac": pembeSac, sakal, "turkuaz-sac": turkuazSac, "yesil-sac": yesilSac,
};
const SOURCES = { redCar, yellowCar, nightSky, fence, hydrant, city, barrel, skyline, ground };
type Images<Key extends string> = Record<Key, HTMLImageElement>;
export type SceneImages = Images<keyof typeof SOURCES>;
export type ArcadeImages = SceneImages & { fighters: Images<CharacterId> };

async function load<Key extends string>(sources: Record<Key, { src: string }>) {
  const entries = await Promise.all(Object.entries<{ src: string }>(sources).map(async ([name, source]) => {
    const image = new Image();
    image.src = source.src;
    await image.decode();
    return [name, image] as const;
  }));
  return Object.fromEntries(entries) as Images<Key>;
}
export const loadSceneImages = (): Promise<SceneImages> => load(SOURCES);
export async function loadArcadeImages(): Promise<ArcadeImages> {
  const [scene, fighters] = await Promise.all([loadSceneImages(), load(FIGHTER_SHEETS)]);
  return { ...scene, fighters };
}

/** Dövüşçülerin görünüşü, özellikleri ve bir ayrıcalığı. Karakterlerin adı yoktur; `look` yalnız ekran okuyucuya okunur. Çizim bilgisi `images.ts` içindedir. */
export const STATS = [
  { key: "speed", label: "Hız" }, { key: "power", label: "Güç" }, { key: "health", label: "Can" }, { key: "jump", label: "Zıplama" },
] as const;
type Stats = Record<(typeof STATS)[number]["key"], number>;

/** Belirtilmeyen ayrıcalık etkisizdir. */
type Perk = {
  energyGain?: number; shotSpeed?: number; guardDamage?: number; heavyPush?: number; startEnergy?: number;
  reach?: number; airDamage?: number; hurtSeconds?: number; heal?: number; specialCost?: number;
};
/** `agile` tekme atar, `strong` yumrukla ileri atılır; kare düzenleri farklıdır. */
export type Body = "agile" | "strong";
export type Character = Stats & { id: string; look: string; body: Body; trait: string; perk: Perk };

/** Özellikler 1 ile 5 arasındadır ve toplamları eşittir; denge `arcade-fight.test.ts` içinde ölçülür. */
export const CHARACTERS = [
  { id: "pembe-sac", look: "Pembe saçlı", body: "agile", speed: 3, power: 3, health: 3, jump: 3, trait: "Enerjisi hızlı dolar.", perk: { energyGain: 1.7 } },
  { id: "yesil-sac", look: "Yeşil saçlı", body: "strong", speed: 5, power: 2, health: 3, jump: 2, trait: "Özel atışı çok hızlı uçar.", perk: { shotSpeed: 1.6 } },
  { id: "gozluk", look: "Gözlüklü", body: "agile", speed: 3, power: 2, health: 4, jump: 3, trait: "Korunurken hiç can kaybetmez.", perk: { guardDamage: 0 } },
  { id: "sakal", look: "Sakallı", body: "strong", speed: 1, power: 5, health: 4, jump: 2, trait: "Güçlü vuruşu rakibi uzağa savurur.", perk: { heavyPush: 1.7 } },
  { id: "turkuaz-sac", look: "Turkuaz saçlı", body: "agile", speed: 4, power: 3, health: 2, jump: 3, trait: "Her raunda dolu enerjiyle başlar.", perk: { startEnergy: 100 } },
  { id: "kasket", look: "Kasketli", body: "strong", speed: 2, power: 4, health: 3, jump: 3, trait: "Vuruşları daha uzağa yetişir.", perk: { reach: 6 } },
  { id: "kulaklik", look: "Mavi saçlı, kulaklıklı", body: "agile", speed: 5, power: 2, health: 1, jump: 4, trait: "Havadaki vuruşu çok serttir.", perk: { airDamage: 2 } },
  { id: "kabarik-sac", look: "Kabarık saçlı", body: "strong", speed: 3, power: 2, health: 5, jump: 2, trait: "Darbe alınca çabuk toparlanır.", perk: { hurtSeconds: 0.24 } },
  { id: "bere", look: "Bereli", body: "agile", speed: 3, power: 2, health: 3, jump: 4, trait: "Vuruşu tutunca biraz can kazanır.", perk: { heal: 1 } },
  { id: "beyaz-sac", look: "Beyaz saçlı", body: "strong", speed: 3, power: 4, health: 3, jump: 2, trait: "Özel atışı daha az enerji harcar.", perk: { specialCost: 28 } },
] as const satisfies readonly Character[];
export type CharacterId = (typeof CHARACTERS)[number]["id"];

import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { strToU8, zipSync } from "fflate";
import sharp from "sharp";
import type { Database } from "../src/db/client";
import { files } from "../src/db/schema";
import type { FileStorage } from "../src/modules/files/storage";

/** Galerideki örnek fotoğraflar (CC BY 2.0, kaynaklar docs/gorsel-kaynaklari.md içinde). Aralar en az beş saattir; her biri galeride ayrı durur. */
export const DEMO_PHOTOS: { name: string; event: "running" | "archived"; day: 0 | 1; time: string; caption: string; alt: string; credit: string; /** Onay ekranında bekleyen örnek. */ isPending?: true }[] = [
  { name: "salon", event: "running", day: 0, time: "21:10", caption: "Masalar hazır, kapı birazdan açılıyor", alt: "Uzun masaların dizildiği boş salon", credit: "lablog activities" },
  { name: "gece", event: "running", day: 0, time: "04:05", caption: "Gecenin dördü, lambalar hâlâ açık", alt: "Karanlık salonda masa lambalarıyla aydınlanan çalışma masası", credit: "Sascha Pohflepp" },
  { name: "mola", event: "running", day: 0, time: "10:20", caption: "Sabah kahvaltısı geldi", alt: "Tabaklarda küçük sandviçler ve bir kâse sos", credit: "Jeremy Keith" },
  { name: "lan", event: "running", day: 0, time: "16:00", caption: "Kendi kasasını getiren takım", alt: "Kapağı açık kırmızı bilgisayar kasası ve fare", credit: "Sinchen.Lin" },
  { name: "plan", event: "running", day: 1, time: "21:30", caption: "İş planı duvara asıldı", alt: "Kahverengi kâğıda yapıştırılmış el yazısı notlar", credit: "Cristiano Betta" },
  { name: "ekran", event: "running", day: 1, time: "03:40", caption: "İki ekran, bir hata, uzun bir gece", alt: "Loş odada yan yana iki dizüstü bilgisayar", credit: "Takumi Suidu" },
  { name: "tahta", event: "running", day: 1, time: "10:00", caption: "Tahtada herkesin imzası var", alt: "Üzeri yazı ve imza dolu beyaz tahta", credit: "MyLifeStory" },
  { name: "turuncu", event: "running", day: 1, time: "15:40", caption: "Son derleme, parmaklar çapraz", alt: "Turuncu duvarın önünde açık bir dizüstü bilgisayar", credit: "Dudu Pontes", isPending: true },
  { name: "atolye", event: "archived", day: 0, time: "21:10", caption: "Kurallar anlatılıyor", alt: "Beyaz tahtanın önünde konuşan biri ve dinleyen iki kişi", credit: "andydrizen" },
  { name: "robot", event: "archived", day: 0, time: "04:05", caption: "Kumandayı da kendileri yaptı", alt: "Masada kablolu küçük bir araba ve üzerinde çalışan eller", credit: ".dh" },
  { name: "cizim", event: "archived", day: 0, time: "10:20", caption: "Doku denemeleri kumaşla başladı", alt: "Kesim altlığında renkli kumaş üçgenleri", credit: "Tim Regan" },
  { name: "kol", event: "archived", day: 0, time: "16:00", caption: "İlk oynanış testi", alt: "Yeşil saydam oyun kolu", credit: "Cristiano Betta" },
  { name: "ders", event: "archived", day: 1, time: "21:30", caption: "Çarpışma hesabı tahtada", alt: "Yeşil tahtaya yazan biri, arkadan", credit: "chia ying Yang" },
  { name: "kek", event: "archived", day: 1, time: "03:40", caption: "Gece sürprizi: kek", alt: "Kutuda kremalı küçük kekler", credit: "Gavin Tapp" },
  { name: "sahne", event: "archived", day: 1, time: "10:00", caption: "Sunumlar başladı, salon dolu", alt: "Kırmızı koltuklu salonda sunumu izleyenler, arkadan", credit: "Maurice Svay" },
  { name: "kupa", event: "archived", day: 1, time: "15:40", caption: "Kupa sahibini bekliyor", alt: "Panjurun önünde iki katlı altın rengi kupa", credit: "Emi Yañez" },
];

type File = typeof files.$inferInsert;

/** Üretilen örnek dosyayı depoya ve `files` tablosuna yazar. */
async function store(db: Database, storage: FileStorage, data: Uint8Array, file: Pick<File, "purpose" | "eventId" | "originalName" | "mimeType" | "visibility"> & { uploadedBy?: string }) {
  const key = randomUUID();
  const storageKey = `${file.purpose}/${key.slice(0, 2)}/${key}`;
  await storage.putBuffer(storageKey, data);
  const [row] = await db.insert(files).values({ ...file, storageKey, sizeBytes: data.length, sha256: createHash("sha256").update(data).digest("hex"), scanStatus: "clean" }).returning({ id: files.id });
  return row.id;
}

/** Tepeler, ay ve bir ışık yolundan oluşan sahne; renkler ve `seed` her görseli farklı yapar. */
export async function scene(db: Database, storage: FileStorage, options: { purpose: "theme_image" | "game_image" | "sponsor_logo"; eventId: string; name: string; colors: [string, string, string]; seed: number; uploadedBy?: string }) {
  const [sky, hill, light] = options.colors;
  const wave = (base: number, height: number, phase: number) => `M0 900 L0 ${base} ${Array.from({ length: 9 }, (_, i) => `L${i * 200} ${base - Math.round(height * Math.abs(Math.sin(i * 0.9 + phase + options.seed)))}`).join(" ")} L1600 900 Z`;
  const stars = Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 397 + options.seed * 71) % 1600}" cy="${(i * 211 + options.seed * 37) % 480}" r="${1 + (i % 3)}"/>`).join("");
  const x = 300 + ((options.seed * 331) % 1000);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><rect width="1600" height="900" fill="${sky}"/><g fill="${light}" opacity=".7">${stars}</g><circle cx="${x}" cy="260" r="110" fill="${light}"/>
    <path d="${wave(620, 180, 0)}" fill="${hill}" opacity=".55"/><path d="${wave(740, 160, 1.7)}" fill="${hill}"/><path d="M${x - 30} 900 Q${x + 120} 760 ${x} 640 L${x + 14} 640 Q${x + 190} 770 ${x + 90} 900 Z" fill="${light}" opacity=".85"/></svg>`;
  return store(db, storage, await sharp(Buffer.from(svg)).webp({ quality: 82 }).toBuffer(), {
    purpose: options.purpose, eventId: options.eventId, originalName: `${options.name}.webp`, mimeType: "image/webp", visibility: options.purpose === "theme_image" || options.purpose === "sponsor_logo" ? "public" : "private", uploadedBy: options.uploadedBy,
  });
}

export const demoPhoto = async (db: Database, storage: FileStorage, options: { eventId: string; name: string; uploadedBy: string }) =>
  store(db, storage, await readFile(`scripts/demo-fotograflar/${options.name}.webp`), { purpose: "media", eventId: options.eventId, originalName: `ornek-${options.name}.webp`, mimeType: "image/webp", visibility: "private", uploadedBy: options.uploadedBy });

/** Tarayıcıda gerçekten oynanan küçük oyun: düşen ışıkları topla. */
export async function playableGame(db: Database, storage: FileStorage, options: { eventId: string; title: string; colors: [string, string, string]; uploadedBy: string }) {
  const [sky, hill, light] = options.colors;
  const html = `<!doctype html><html lang="tr"><meta charset="utf-8"><title>${options.title}</title><style>html,body{margin:0;height:100%;background:${sky}}canvas{display:block;width:100%;height:100%}</style><canvas id="c" tabindex="0" aria-label="${options.title}"></canvas><script src="oyun.js"></script></html>`;
  const script = `const c=document.getElementById("c"),g=c.getContext("2d");let w,h,x,keys={},drops=[],score=0,time=45,last=0;
const size=()=>{w=c.width=innerWidth;h=c.height=innerHeight;x??=w/2};addEventListener("resize",size);size();
addEventListener("keydown",e=>{keys[e.key]=1;if(time<=0&&e.key===" "){time=45;score=0;drops=[]}});addEventListener("keyup",e=>{keys[e.key]=0});
c.addEventListener("pointermove",e=>{x=e.clientX});c.addEventListener("pointerdown",()=>{if(time<=0){time=45;score=0;drops=[]}});
function frame(t){const d=Math.min(.05,(t-last)/1000||0);last=t;if(time>0){time-=d;if(keys.ArrowLeft)x-=w*.7*d;if(keys.ArrowRight)x+=w*.7*d;x=Math.max(40,Math.min(w-40,x));
if(Math.random()<d*2.2)drops.push({x:30+Math.random()*(w-60),y:-20,v:h*(.25+Math.random()*.3)});for(const p of drops)p.y+=p.v*d;
drops=drops.filter(p=>{if(p.y>h-60&&Math.abs(p.x-x)<50){score++;return false}return p.y<h})}
g.fillStyle="${sky}";g.fillRect(0,0,w,h);g.fillStyle="${hill}";g.fillRect(0,h-30,w,30);g.fillStyle="${light}";for(const p of drops){g.beginPath();g.arc(p.x,p.y,10,0,7);g.fill()}
g.fillRect(x-45,h-46,90,16);g.font="600 22px system-ui";g.fillText("Işık: "+score+"   Süre: "+Math.max(0,Math.ceil(time)),20,36);
if(time<=0){g.textAlign="center";g.font="700 34px system-ui";g.fillText("Bitti. "+score+" ışık topladın.",w/2,h/2);g.font="20px system-ui";g.fillText("Yeniden başlamak için dokun veya boşluk tuşuna bas.",w/2,h/2+40);g.textAlign="left"}requestAnimationFrame(frame)}
requestAnimationFrame(frame);`;
  return store(db, storage, zipSync({ "index.html": strToU8(html), "oyun.js": strToU8(script) }), { purpose: "game_build", eventId: options.eventId, originalName: "oyun.zip", mimeType: "application/zip", visibility: "private", uploadedBy: options.uploadedBy });
}

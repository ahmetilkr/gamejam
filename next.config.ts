import type { NextConfig } from "next";

const securityHeaders = [
  // İçerik güvenliği ilkesi her istekte yeniden üretilir: src/proxy.ts
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Tek kullanımlık bağlantı başka siteye sızmaz. "no-referrer" kullanılmaz: Origin'i boşaltıp CSRF denetimini bozar.
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

const nextConfig: NextConfig = {
  // Tarayıcı testleri ayrı klasöre derler; o sırada açık olan sitenin dosyaları değişmez.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  // Yazı tipi verilerini kendi klasöründen okur; paketlenirse bulamaz.
  serverExternalPackages: ["pdfkit"],
  // Açılıştaki ön hazırlık istekleri terminali doldurmasın (scripts/warm-routes.mts); yalnızca geliştirmede geçerli.
  logging: { incomingRequests: { ignore: [/[?&]on-hazirlik=1/] } },
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
  // cacheComponents bilerek kapalı: açıkken yetkisiz sayfalar 404 yerine 200 döner. Sayfaların çoğu kişiye özeldir.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

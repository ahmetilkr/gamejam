import type { NextConfig } from "next";

const securityHeaders = [
  // Sayfa başka siteye gömülemez, formlar yalnızca bu siteye gönderilir. Betik kaynağı kısıtı henüz yok.
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; form-action 'self'; base-uri 'self'; object-src 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Tek kullanımlık bağlantı başka siteye sızmaz. "no-referrer" kullanılmaz: Origin'i boşaltıp CSRF denetimini bozar.
  { key: "Referrer-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Yazı tipi verilerini kendi klasöründen okur; paketlenirse bulamaz.
  serverExternalPackages: ["pdfkit"],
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

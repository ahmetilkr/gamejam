import { describe, expect, it } from "vitest";
import { routePaths } from "../../scripts/warm-routes.mjs";

const id = "00000000-0000-4000-8000-000000000000";

describe("ön hazırlık adresleri", () => {
  it("klasör gruplarını atar, değişken yerine örnek yazar, sayfa olmayan dosyayı almaz", () => {
    expect(routePaths(["layout.tsx", "(uygulama)\\etkinlikler\\[eventId]\\butce\\page.tsx", "(uygulama)/etkinlikler/[eventId]/actions.ts", "api/dosyalar/route.ts"]))
      .toEqual([`/etkinlikler/${id}/butce`, "/api/dosyalar"]);
  });
  it("ilk tıklanacak sayfaları öne alır", () => {
    expect(routePaths(["arsiv/page.tsx", "(uygulama)/panel/page.tsx", "(hesap)/giris/page.tsx", "page.tsx"])).toEqual(["/", "/giris", "/panel", "/arsiv"]);
  });
});

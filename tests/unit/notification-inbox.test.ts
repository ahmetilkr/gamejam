import { describe, expect, it } from "vitest";
import { eventOfNotification } from "@/modules/notifications/inbox";

const events = [{ id: "a1", name: "Güz Jam" }, { id: "b2", name: "Güz Jam 2025" }];
const find = (body: string, href?: string) => eventOfNotification({ title: "Belgen hazır", body, href }, events)?.id;

describe("bildirimin etkinliği", () => {
  it("önce bağlantıdan, yoksa metindeki en uzun addan bulunur", () => {
    expect(find("Güz Jam 2025", "/etkinlikler/a1/devam")).toBe("a1");
    expect(find("Güz Jam 2025", "/belgelerim")).toBe("b2");
    expect(find("Güz Jam")).toBe("a1");
    expect(find("Şifren değişti", "/profil/iki-asamali")).toBeUndefined();
  });
});

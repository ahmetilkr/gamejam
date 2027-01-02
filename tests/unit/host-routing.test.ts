import { describe, expect, it } from "vitest";
import { createHostRouter } from "@/server/host-routing";

describe("alan adına göre yönlendirme", () => {
  const pick = createHostRouter("https://jam.example.com", "https://oyun.jam.example.com");

  it("uygulama ve oyun adreslerini ayırır, büyük harfi önemsemez", () => {
    expect(pick("jam.example.com")).toBe("app");
    expect(pick("OYUN.jam.example.com")).toBe("games");
  });

  it("tanınmayan veya eksik adı hiçbir yere göndermez", () => {
    expect(pick("baska.example.com")).toBeNull();
    expect(pick("jam.example.com:8080")).toBeNull();
    expect(pick(undefined)).toBeNull();
  });

  it("iki adres aynıysa açılmaz", () => {
    expect(() => createHostRouter("https://jam.example.com", "https://jam.example.com:8443")).toThrow(/farklı alan adlarında/);
  });
});

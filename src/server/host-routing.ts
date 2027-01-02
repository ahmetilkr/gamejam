/**
 * Yayında uygulama ile oyun sunucusu aynı kapıyı paylaşır; isteğin hangisine gideceğini Host başlığı belirler.
 * Adresler farklı olmak zorundadır, yoksa oyun kodu uygulamayla aynı kökende çalışırdı. Tanınmayan ad hiçbirine gitmez.
 */
export function createHostRouter(appUrl: string, gamesUrl: string) {
  const app = new URL(appUrl);
  const games = new URL(gamesUrl);
  if (app.hostname === games.hostname) throw new Error("APP_URL ve GAMES_URL farklı alan adlarında olmalı.");
  return (host: string | undefined): "app" | "games" | null => {
    const name = host?.trim().toLowerCase();
    return name === app.host ? "app" : name === games.host ? "games" : null;
  };
}

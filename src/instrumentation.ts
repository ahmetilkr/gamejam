/** Sunucu açılırken bir kez çalışır; eksik ayarla istek karşılanmaz. */
export async function register() {
  const { getEnv } = await import("./env");
  getEnv();
}

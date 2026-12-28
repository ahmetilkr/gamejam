/**
 * Beklenmeyen hatayı kaydeder. Veritabanı hatasının iletisi sorgu değerlerini (e-posta, özet)
 * içerdiği için yalnızca türü, kodu ve kısıt adı yazılır.
 */
export function logUnexpectedError(context: string, error: unknown) {
  const cause = error instanceof Error && error.cause ? error.cause : error;
  const details = cause as { name?: string; code?: string; constraint?: string };
  console.error("[hata]", context, { name: details?.name, code: details?.code, constraint: details?.constraint });
}

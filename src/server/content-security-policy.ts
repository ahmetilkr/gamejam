/**
 * Betikler yalnızca o istek için üretilen rastgele değerle çalışır; sayfaya sızan bir `<script>` çalışmaz.
 * `style` özniteliği etkinlik temaları için açıktır. Oyun çerçevesi yalnızca oyun sunucusundan açılır.
 */
export function contentSecurityPolicy({ nonce, gamesOrigin, isDevelopment, isHttps }: { nonce: string; gamesOrigin: string; isDevelopment: boolean; isHttps: boolean }) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDevelopment ? " 'unsafe-eval'" : ""}`,
    isDevelopment ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`, "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob:", "media-src 'self' blob:", "font-src 'self' data:",
    `connect-src 'self'${isDevelopment ? " ws:" : ""}`, `frame-src ${gamesOrigin}`, "worker-src 'self' blob:",
    "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
    ...(isHttps ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

type Props = { fileId: string; alt: string; sizes?: string; className?: string; priority?: boolean };

/**
 * Yüklenen görseli ekrana uygun boyutta getirir. next/image kullanılmaz: özel görseller oturum çereziyle
 * okunur, next/image ise dosyayı çerezsiz ister ve sonucu herkese açık önbelleğe koyar.
 */
export function StoredImage({ fileId, alt, sizes = "100vw", className, priority }: Props) {
  const url = `/api/dosyalar/${fileId}`;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`${url}?g=640`} srcSet={[320, 640, 1280].map((w) => `${url}?g=${w} ${w}w`).join(", ")} sizes={sizes} alt={alt}
      className={className} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} decoding="async" />
  );
}

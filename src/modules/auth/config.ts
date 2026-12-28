/** Kimlik doğrulama süre ve sınırları tek yerde durur. */
export const SESSION_ABSOLUTE_HOURS = 12;
export const SESSION_IDLE_MINUTES = 60;
export const PASSWORD_RESET_MINUTES = 30;
export const ACTIVATION_HOURS = 48;
/** Şifre doğrulandıktan sonra kodu girmek için tanınan süre. */
export const LOGIN_CHALLENGE_MINUTES = 5;
export const TWO_FACTOR_SETUP_MINUTES = 15;
export const RECOVERY_CODE_COUNT = 10;

/** Tek etkenli girişte OWASP/NIST önerisi en az 15 karakterdir; karakter türü zorunluluğu yoktur. */
export const PASSWORD_MIN_LENGTH = 15;
export const PASSWORD_MAX_LENGTH = 128;

export const ATTEMPT_WINDOW_MINUTES = 15;
export const ATTEMPT_LIMITS = {
  login: { perEmail: 5, perIp: 30 },
  password_reset: { perEmail: 3, perIp: 10 },
  password_change: { perEmail: 5, perIp: 30 },
  /** Altı haneli kod 5 denemede tahmin edilemez; sınır IP'den bağımsız olarak hesaba işler. */
  second_factor: { perEmail: 5, perIp: 30 },
  /** Girişsiz dosya yükleme (başvuru transkripti). Kampüste çok kişi aynı IP'yi paylaştığı için geniştir. */
  upload: { perEmail: 60, perIp: 60 },
  application: { perEmail: 5, perIp: 40 },
  /** Yarışma salonundaki herkes aynı IP'yi paylaşabilir. */
  vote: { perEmail: 10, perIp: 300 },
  signup: { perEmail: 3, perIp: 20 },
  application_link: { perEmail: 3, perIp: 30 },
} as const;

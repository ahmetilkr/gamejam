/** `toLowerCase` dil bağımsızdır; Türkçe Windows'ta "I" harfi "ı" olmaz. */
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

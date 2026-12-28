export type AppErrorCode =
  | "NOT_FOUND"
  | "QUOTA_FULL"
  | "QUOTA_EMPTY"
  | "LOGIN_REQUIRED"
  | "INVALID_INPUT"
  | "INVALID_CREDENTIALS"
  | "INVALID_TOKEN"
  | "TOO_MANY_ATTEMPTS"
  | "FORBIDDEN"
  | "CONFLICT"
  | "LAST_ADMIN"
  | "ARCHIVED"
  | "FILE_REJECTED"
  | "STORAGE_FULL"
  | "CLOSED";

/** Form alanına bağlı hata; iletiler alanların altında görünür. */
export class FieldErrors extends Error {
  constructor(readonly fields: Record<string, string>) {
    super("Alan hataları");
    this.name = "FieldErrors";
  }
}

/** İş kuralı ihlali. Beklenmeyen hatalardan bu sınıfla ayrılır. */
export class AppError extends Error {
  constructor(readonly code: AppErrorCode, message: string) {
    super(message);
    this.name = "AppError";
  }
}

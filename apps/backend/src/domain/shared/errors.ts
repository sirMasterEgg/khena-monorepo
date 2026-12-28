import type { ErrorCode } from "@khena/shared";

/**
 * Error yang boleh dilempar domain & application. TIDAK berisi status HTTP:
 * penerjemahan code → status ada di presentation/http/error-status.ts.
 * `message` bahasa Inggris huruf kecil dan aman ditampilkan ke client.
 */
export abstract class DomainError extends Error {
  abstract readonly code: ErrorCode;

  constructor(
    message: string,
    readonly details: unknown = null,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class NotFoundError extends DomainError {
  readonly code = "NOT_FOUND";
}
export class ConflictError extends DomainError {
  readonly code = "CONFLICT";
}
/** Input valid secara bentuk, tapi melanggar aturan bisnis. */
export class BusinessRuleError extends DomainError {
  readonly code = "BAD_REQUEST";
}
export class UnauthorizedError extends DomainError {
  readonly code = "UNAUTHORIZED";
  constructor(message = "unauthorized") {
    super(message);
  }
}
export class ForbiddenError extends DomainError {
  readonly code = "FORBIDDEN";
  constructor(message = "forbidden") {
    super(message);
  }
}
export class PayloadTooLargeError extends DomainError {
  readonly code = "PAYLOAD_TOO_LARGE";
}
export class UnsupportedMediaTypeError extends DomainError {
  readonly code = "UNSUPPORTED_MEDIA_TYPE";
}
export class RateLimitedError extends DomainError {
  readonly code = "RATE_LIMITED";
  constructor(message = "too many requests") {
    super(message);
  }
}
/** Token captcha kosong, kedaluwarsa, sudah dipakai, atau ditolak. */
export class CaptchaFailedError extends DomainError {
  readonly code = "CAPTCHA_FAILED";
  constructor(message = "captcha verification failed") {
    super(message);
  }
}
/** Layanan captcha tidak bisa dihubungi atau salah konfigurasi. Request tetap ditolak (K64). */
export class CaptchaUnavailableError extends DomainError {
  readonly code = "CAPTCHA_UNAVAILABLE";
  constructor(message = "captcha verification unavailable") {
    super(message);
  }
}
/** Provider ongkir (Biteship) gagal / tidak memberi tarif. */
export class ShippingProviderError extends DomainError {
  readonly code = "SHIPPING_ERROR";
  constructor(message = "failed to calculate shipping cost") {
    super(message);
  }
}
/** Payment gateway (Midtrans) gagal. */
export class PaymentProviderError extends DomainError {
  readonly code = "PAYMENT_ERROR";
  constructor(message = "failed to create payment") {
    super(message);
  }
}

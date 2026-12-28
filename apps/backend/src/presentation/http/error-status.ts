import type { ErrorCode } from "@khena/shared";

/** Satu-satunya tempat ErrorCode diterjemahkan ke status HTTP (00 §4.2). */
export const ERROR_HTTP_STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 422,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  RATE_LIMITED: 429,
  CAPTCHA_FAILED: 403,
  CAPTCHA_UNAVAILABLE: 503,
  SHIPPING_ERROR: 502,
  PAYMENT_ERROR: 502,
  INTERNAL_ERROR: 500,
};

export function errorBody(code: ErrorCode, message: string, details: unknown = null) {
  return { error: { code, message, details } };
}

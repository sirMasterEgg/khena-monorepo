/**
 * Bentuk envelope SEMUA response backend (lihat docs/instruksi/00 §4).
 * Dipakai backend (skema response) dan kedua frontend (parsing response).
 */

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** Sukses, satu objek. */
export interface DataEnvelope<T> {
  data: T;
}

/** Sukses, array. Selalu dengan meta, termasuk list kecil. */
export interface ListEnvelope<T> {
  data: T[];
  meta: PaginationMeta;
}

export const ERROR_CODES = [
  "VALIDATION_ERROR",
  "BAD_REQUEST",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "PAYLOAD_TOO_LARGE",
  "UNSUPPORTED_MEDIA_TYPE",
  "RATE_LIMITED",
  "CAPTCHA_FAILED",
  "CAPTCHA_UNAVAILABLE",
  "SHIPPING_ERROR",
  "PAYMENT_ERROR",
  "INTERNAL_ERROR",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** Isi `details` untuk VALIDATION_ERROR. */
export interface ValidationIssue {
  path: string;
  message: string;
}

export interface ErrorBody {
  code: ErrorCode;
  message: string;
  details: unknown;
}

export interface ErrorEnvelope {
  error: ErrorBody;
}

export const PAGINATION = {
  defaultPage: 1,
  defaultLimit: 20,
  maxLimit: 100,
} as const;

/** Hitung meta pagination. totalPages 0 kalau tidak ada data. */
export function buildPaginationMeta(page: number, limit: number, total: number): PaginationMeta {
  return { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) };
}

export function isErrorEnvelope(value: unknown): value is ErrorEnvelope {
  if (typeof value !== "object" || value === null || !("error" in value)) return false;
  const error = (value as { error: unknown }).error;
  return (
    typeof error === "object" &&
    error !== null &&
    typeof (error as { code?: unknown }).code === "string" &&
    typeof (error as { message?: unknown }).message === "string"
  );
}

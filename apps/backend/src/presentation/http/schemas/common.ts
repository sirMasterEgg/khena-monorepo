import { PAGINATION } from "@khena/shared";
import { type TSchema, t } from "elysia";

/** { data: T } */
export const dataEnvelope = <T extends TSchema>(schema: T) => t.Object({ data: schema });

export const paginationMeta = t.Object({
  page: t.Number(),
  limit: t.Number(),
  total: t.Number(),
  totalPages: t.Number(),
});

/** { data: T[], meta } */
export const listEnvelope = <T extends TSchema>(item: T) =>
  t.Object({ data: t.Array(item), meta: paginationMeta });

export const errorEnvelope = t.Object({
  error: t.Object({ code: t.String(), message: t.String(), details: t.Unknown() }),
});

/** Spread ke opsi `response` route: { 200: dataEnvelope(x), ...errorResponses } */
export const errorResponses = {
  400: errorEnvelope,
  401: errorEnvelope,
  403: errorEnvelope,
  404: errorEnvelope,
  409: errorEnvelope,
  422: errorEnvelope,
};

/** Query pagination standar. Spread ke t.Object query endpoint list. */
export const paginationQuery = {
  page: t.Optional(t.Numeric({ minimum: 1, default: PAGINATION.defaultPage })),
  limit: t.Optional(
    t.Numeric({ minimum: 1, maximum: PAGINATION.maxLimit, default: PAGINATION.defaultLimit }),
  ),
};

/** Baca page/limit dengan default (00 §4.1). */
export function toPageQuery(query: { page?: number; limit?: number }) {
  return {
    page: query.page ?? PAGINATION.defaultPage,
    limit: query.limit ?? PAGINATION.defaultLimit,
  };
}

/** Ubah Paginated<T> domain + mapper menjadi body list envelope. */
export function toListBody<T, R>(
  result: { items: T[]; total: number; page: number; limit: number },
  map: (item: T) => R,
) {
  return {
    data: result.items.map(map),
    meta: {
      page: result.page,
      limit: result.limit,
      total: result.total,
      totalPages: result.total === 0 ? 0 : Math.ceil(result.total / result.limit),
    },
  };
}

/**
 * Skema enum dari daftar nilai, mis. literalUnion(CATEGORY_STATUSES). Tipe statis = union nilainya.
 * `default: undefined` WAJIB: t.UnionEnum Elysia otomatis memberi default = nilai pertama, sehingga
 * field Optional yang tidak dikirim terisi diam-diam (PATCH tanpa status mereset ke "draft",
 * filter query tanpa status hanya menampilkan "draft").
 */
export function literalUnion<const T extends readonly [string, ...string[]]>(values: T) {
  return t.UnionEnum(values, { default: undefined });
}

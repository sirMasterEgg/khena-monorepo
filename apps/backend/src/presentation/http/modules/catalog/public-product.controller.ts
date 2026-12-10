import { Elysia, t } from "elysia";
import type { PublicProductSort } from "../../../../application/ports/public-catalog.query";
import type { Container } from "../../../../container";
import { contextOf } from "../../request-state";
import { runAction } from "../../run-action";
import {
  dataEnvelope,
  errorResponses,
  listEnvelope,
  literalUnion,
  toListBody,
} from "../../schemas/common";

const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 48;

/** `sort` baru (newest, price_asc, ...) atau gaya lama (`name`/`price` + `orderDir`). */
const SORTS = ["newest", "price_asc", "price_desc", "name", "price"] as const;

export function resolveSort(sort: (typeof SORTS)[number] | undefined, orderDir?: "asc" | "desc") {
  const descending = orderDir === "desc";
  if (sort === "price")
    return (descending ? "price_desc" : "price_asc") satisfies PublicProductSort;
  if (sort === "name") return (descending ? "name_desc" : "name") satisfies PublicProductSort;
  return sort ?? "newest";
}

const nullable = <T extends ReturnType<typeof t.String>>(schema: T) => t.Union([schema, t.Null()]);
const categorySchema = t.Object({ id: t.String(), name: t.String(), slug: t.String() });

export const summarySchema = t.Object({
  id: t.String(),
  slug: t.String(),
  name: t.String(),
  sku: t.String(),
  baseSku: t.String(),
  category: categorySchema,
  image: nullable(t.String()),
  imageAlt: nullable(t.String()),
  price: t.Number(),
  discountPercent: t.Number(),
  priceAfterDiscount: t.Number(),
  stock: t.Number(),
  inStock: t.Boolean(),
});

const dimensionSchema = t.Object({
  width: t.Union([t.Number(), t.Null()]),
  depth: t.Union([t.Number(), t.Null()]),
  height: t.Union([t.Number(), t.Null()]),
  weight: t.Union([t.Number(), t.Null()]),
  image: nullable(t.String()),
});

const detailSchema = t.Object({
  id: t.String(),
  slug: t.String(),
  name: t.String(),
  sku: t.String(),
  description: t.String(),
  category: categorySchema,
  materialAndCare: t.Object({
    materials: nullable(t.String()),
    careInstructions: t.Array(t.String()),
  }),
  dimensions: t.Object({ product: dimensionSchema, box: dimensionSchema }),
  media: t.Array(t.String()),
  variants: t.Array(
    t.Object({
      id: t.String(),
      sku: t.String(),
      images: t.Array(t.String()),
      color: t.Union([
        t.Object({
          id: t.String(),
          name: t.String(),
          hexCode: t.String(),
          swatch: nullable(t.String()),
        }),
        t.Null(),
      ]),
      price: t.Number(),
      discountPercent: t.Number(),
      priceAfterDiscount: t.Number(),
      stock: t.Number(),
    }),
  ),
});

const keyParams = t.Object({ key: t.String({ minLength: 1, maxLength: 120 }) });

/** Storefront: tanpa guard. Respons TIDAK memuat kolom audit atau data internal (harga modal dll). */
export const publicProductController = (c: Container) =>
  new Elysia({ name: "public-product-controller", prefix: "/products" })
    .get(
      "/",
      async ({ query, request }) => {
        const result = await runAction(
          c.logger,
          c.useCases.catalog.listPublicProducts,
          {
            search: query.search,
            roomSlug: query.room,
            categorySlug: query.category,
            collectionSlug: query.collection,
            colorId: query.color,
            minPrice: query.minPrice,
            maxPrice: query.maxPrice,
            sort: resolveSort(query.sort, query.orderDir),
            page: query.page ?? 1,
            limit: query.limit ?? DEFAULT_LIMIT,
          },
          contextOf(request),
        );
        return toListBody(result, (item) => item);
      },
      {
        query: t.Object({
          page: t.Optional(t.Numeric({ minimum: 1 })),
          limit: t.Optional(t.Numeric({ minimum: 1, maximum: MAX_LIMIT })),
          search: t.Optional(t.String({ maxLength: 100 })),
          room: t.Optional(t.String({ maxLength: 120 })),
          category: t.Optional(t.String({ maxLength: 120 })),
          collection: t.Optional(t.String({ maxLength: 200 })),
          color: t.Optional(t.String({ format: "uuid" })),
          minPrice: t.Optional(t.Numeric({ minimum: 0 })),
          maxPrice: t.Optional(t.Numeric({ minimum: 0 })),
          sort: t.Optional(literalUnion(SORTS)),
          orderDir: t.Optional(literalUnion(["asc", "desc"] as const)),
        }),
        response: { 200: listEnvelope(summarySchema), ...errorResponses },
      },
    )
    // Harus sebelum `/:key` supaya "id" tidak dibaca sebagai key.
    .get(
      "/id/:id",
      async ({ params, request }) => {
        const data = await runAction(
          c.logger,
          c.useCases.catalog.getPublicProductById,
          { id: params.id },
          contextOf(request),
        );
        return { data };
      },
      {
        params: t.Object({ id: t.String({ format: "uuid" }) }),
        response: { 200: dataEnvelope(detailSchema), ...errorResponses },
      },
    )
    .get(
      "/:key/related",
      async ({ params, request }) => {
        const data = await runAction(
          c.logger,
          c.useCases.catalog.listRelatedPublicProducts,
          { key: params.key },
          contextOf(request),
        );
        return { data };
      },
      {
        params: keyParams,
        response: { 200: dataEnvelope(t.Array(summarySchema)), ...errorResponses },
      },
    )
    .get(
      "/:key",
      async ({ params, request }) => {
        const data = await runAction(
          c.logger,
          c.useCases.catalog.getPublicProduct,
          { key: params.key },
          contextOf(request),
        );
        return { data };
      },
      {
        params: keyParams,
        response: { 200: dataEnvelope(detailSchema), ...errorResponses },
      },
    );

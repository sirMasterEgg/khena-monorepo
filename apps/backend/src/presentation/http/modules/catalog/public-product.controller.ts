import { Elysia, t } from "elysia";
import { PUBLIC_PRODUCT_SORTS } from "../../../../application/ports/public-catalog.query";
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

const imageSchema = t.Object({ url: t.String(), altText: t.Union([t.String(), t.Null()]) });
const nullable = <T extends ReturnType<typeof t.String>>(schema: T) => t.Union([schema, t.Null()]);
const categorySchema = t.Object({ id: t.String(), name: t.String(), slug: t.String() });
const colorSchema = t.Union([t.Object({ name: t.String(), hexCode: t.String() }), t.Null()]);

const summarySchema = t.Object({
  id: t.String(),
  slug: t.String(),
  name: t.String(),
  category: categorySchema,
  image: t.Union([imageSchema, t.Null()]),
  price: t.Number(),
  compareAtPrice: t.Union([t.Number(), t.Null()]),
  inStock: t.Boolean(),
});

const detailSchema = t.Object({
  id: t.String(),
  slug: t.String(),
  name: t.String(),
  description: t.String(),
  materials: nullable(t.String()),
  category: categorySchema,
  dimensions: t.Object({
    weightGrams: t.Number(),
    lengthCm: t.Union([t.Number(), t.Null()]),
    widthCm: t.Union([t.Number(), t.Null()]),
    heightCm: t.Union([t.Number(), t.Null()]),
  }),
  images: t.Array(imageSchema),
  variants: t.Array(
    t.Object({
      id: t.String(),
      sku: t.String(),
      color: colorSchema,
      price: t.Number(),
      compareAtPrice: t.Union([t.Number(), t.Null()]),
      stock: t.Number(),
      images: t.Array(imageSchema),
    }),
  ),
});

/** Storefront: tanpa guard. Respons TIDAK memuat kolom audit, baseSku, atau data internal. */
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
            categorySlug: query.category,
            sort: query.sort ?? "newest",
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
          category: t.Optional(t.String({ maxLength: 120 })),
          sort: t.Optional(literalUnion(PUBLIC_PRODUCT_SORTS)),
        }),
        response: { 200: listEnvelope(summarySchema), ...errorResponses },
      },
    )
    .get(
      "/:slug",
      async ({ params, request }) => {
        const data = await runAction(
          c.logger,
          c.useCases.catalog.getPublicProduct,
          { slug: params.slug },
          contextOf(request),
        );
        return { data };
      },
      {
        params: t.Object({ slug: t.String({ minLength: 1, maxLength: 120 }) }),
        response: { 200: dataEnvelope(detailSchema), ...errorResponses },
      },
    );

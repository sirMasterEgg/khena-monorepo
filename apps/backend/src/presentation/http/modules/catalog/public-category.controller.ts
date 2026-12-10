import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { contextOf } from "../../request-state";
import { runAction } from "../../run-action";
import {
  errorResponses,
  listEnvelope,
  paginationQuery,
  toListBody,
  toPageQuery,
} from "../../schemas/common";
import { publicCategoryDtoSchema } from "./catalog.schemas";

const roomTypeSchema = t.Object({
  id: t.String(),
  name: t.String(),
  slug: t.String(),
  categories: t.Array(publicCategoryDtoSchema),
});

const productCountSchema = t.Object({ slug: t.String(), productCount: t.Integer() });

/**
 * Storefront: tanpa guard. Daftar room type aktif beserta kategori published-nya; paginasi per
 * room type (room type tanpa kategori published tetap tampil dengan array kosong).
 */
export const publicCategoryController = (c: Container) =>
  new Elysia({ name: "public-category-controller", prefix: "/categories" })
    .get(
      "/product-counts",
      async ({ request }) => {
        const result = await runAction(
          c.logger,
          c.useCases.catalog.countPublicCategoryProducts,
          undefined,
          contextOf(request),
        );
        return toListBody(result, (item) => ({ slug: item.slug, productCount: item.count }));
      },
      { response: { 200: listEnvelope(productCountSchema), ...errorResponses } },
    )
    .get(
      "/",
      async ({ query, request }) => {
        const result = await runAction(
          c.logger,
          c.useCases.catalog.listPublicCategories,
          { ...toPageQuery(query), roomSlug: query.roomType },
          contextOf(request),
        );
        return toListBody(result, (item) => item);
      },
      {
        query: t.Object({
          ...paginationQuery,
          roomType: t.Optional(t.String({ maxLength: 120 })),
        }),
        response: { 200: listEnvelope(roomTypeSchema), ...errorResponses },
      },
    );

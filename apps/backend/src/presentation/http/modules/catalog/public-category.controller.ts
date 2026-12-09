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
import { toPublicCategoryDto } from "./category.mapper";

/** Storefront: tanpa guard. Hanya kategori `published`. */
export const publicCategoryController = (c: Container) =>
  new Elysia({ name: "public-category-controller", prefix: "/categories" }).get(
    "/",
    async ({ query, request }) => {
      const result = await runAction(
        c.logger,
        c.useCases.catalog.listPublicCategories,
        toPageQuery(query),
        contextOf(request),
      );
      return toListBody(result, toPublicCategoryDto);
    },
    {
      query: t.Object({ ...paginationQuery }),
      response: { 200: listEnvelope(publicCategoryDtoSchema), ...errorResponses },
    },
  );

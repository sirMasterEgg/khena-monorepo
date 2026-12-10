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

const nullableString = t.Union([t.String(), t.Null()]);

const collectionSchema = t.Object({
  id: t.String(),
  name: t.String(),
  slug: t.String(),
  coverImage: nullableString,
  heroImage: nullableString,
  totalProducts: t.Number(),
  hasSoldOutProduct: t.Boolean(),
});

/** Storefront: tanpa guard. Hanya collection `published`. */
export const publicCollectionController = (c: Container) =>
  new Elysia({ name: "public-collection-controller", prefix: "/collections" }).get(
    "/",
    async ({ query, request }) => {
      const result = await runAction(
        c.logger,
        c.useCases.catalog.listPublicCollections,
        toPageQuery(query),
        contextOf(request),
      );
      return toListBody(result, (item) => item);
    },
    {
      query: t.Object({ ...paginationQuery }),
      response: { 200: listEnvelope(collectionSchema), ...errorResponses },
    },
  );

import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { userSessionPlugin } from "../../plugins/user-session.plugin";
import { contextOf } from "../../request-state";
import { runAction } from "../../run-action";
import {
  dataEnvelope,
  errorResponses,
  listEnvelope,
  paginationQuery,
  toListBody,
  toPageQuery,
} from "../../schemas/common";
import { summarySchema } from "../catalog/public-product.controller";

const wishlistItemSchema = t.Object({ id: t.String(), product: summarySchema });
const skuParams = t.Object({ sku: t.String({ minLength: 1, maxLength: 100 }) });

/** Wishlist user website: semua endpoint wajib login (tamu 401). */
export const wishlistController = (c: Container) =>
  new Elysia({ name: "wishlist-controller" })
    .use(userSessionPlugin(c))
    .post(
      "/wishlists",
      async ({ body, user, request, set }) => {
        const result = await runAction(
          c.logger,
          c.useCases.wishlist.add,
          { userId: user.userId, sku: body.sku },
          contextOf(request),
        );
        // Idempoten: 201 untuk yang baru, 200 bila produk sudah ada di wishlist.
        set.status = result.created ? 201 : 200;
        return { data: { sku: result.sku } };
      },
      {
        requireUser: true,
        body: t.Object({ sku: t.String({ minLength: 1, maxLength: 100 }) }),
        response: {
          200: dataEnvelope(t.Object({ sku: t.String() })),
          201: dataEnvelope(t.Object({ sku: t.String() })),
          ...errorResponses,
        },
      },
    )
    .get(
      "/wishlists",
      async ({ query, user, request }) => {
        const result = await runAction(
          c.logger,
          c.useCases.wishlist.list,
          { userId: user.userId, ...toPageQuery(query) },
          contextOf(request),
        );
        return toListBody(result, (item) => item);
      },
      {
        requireUser: true,
        query: t.Object({ ...paginationQuery }),
        response: { 200: listEnvelope(wishlistItemSchema), ...errorResponses },
      },
    )
    .delete(
      "/wishlists/:sku",
      async ({ params, user, request }) => {
        await runAction(
          c.logger,
          c.useCases.wishlist.remove,
          { userId: user.userId, sku: params.sku },
          contextOf(request),
        );
        return { data: { sku: params.sku } };
      },
      {
        requireUser: true,
        params: skuParams,
        response: { 200: dataEnvelope(t.Object({ sku: t.String() })), ...errorResponses },
      },
    );

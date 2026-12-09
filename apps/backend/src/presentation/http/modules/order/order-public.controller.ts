import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { RateLimitedError } from "../../../../domain/shared/errors";
import { userSessionPlugin } from "../../plugins/user-session.plugin";
import { clientIp, FixedWindowRateLimiter } from "../../rate-limiter";
import { contextOf } from "../../request-state";
import { runAction } from "../../run-action";
import {
  dataEnvelope,
  errorEnvelope,
  errorResponses,
  listEnvelope,
  paginationQuery,
  toListBody,
  toPageQuery,
} from "../../schemas/common";
import { myOrderDetailSchema, myOrderSummarySchema, trackOrderSchema } from "./order.schemas";

const invoiceParams = t.Object({ invoiceNumber: t.String({ minLength: 1, maxLength: 30 }) });

/** Pelacakan order guest (token) dan riwayat order user login. */
export const orderPublicController = (c: Container) => {
  const trackLimiter = new FixedWindowRateLimiter({ limit: 30, windowMs: 60_000 });
  return new Elysia({ name: "order-public-controller" })
    .use(userSessionPlugin(c))
    .get(
      "/orders/track/:invoiceNumber",
      async ({ params, query, request, server }) => {
        if (!trackLimiter.consume(clientIp(request, server, c.config.trustProxy)))
          throw new RateLimitedError();
        const data = await runAction(
          c.logger,
          c.useCases.order.track,
          { invoiceNumber: params.invoiceNumber, token: query.token },
          contextOf(request),
        );
        return { data };
      },
      {
        params: invoiceParams,
        query: t.Object({ token: t.String({ minLength: 1, maxLength: 100 }) }),
        response: { 200: dataEnvelope(trackOrderSchema), ...errorResponses, 429: errorEnvelope },
      },
    )
    .get(
      "/me/orders",
      async ({ query, user, request }) => {
        const result = await runAction(
          c.logger,
          c.useCases.order.listMyOrders,
          { userId: user.userId, ...toPageQuery(query) },
          contextOf(request),
        );
        return toListBody(result, (item) => item);
      },
      {
        requireUser: true,
        query: t.Object({ ...paginationQuery }),
        response: { 200: listEnvelope(myOrderSummarySchema), ...errorResponses },
      },
    )
    .get(
      "/me/orders/:invoiceNumber",
      async ({ params, user, request }) => {
        const data = await runAction(
          c.logger,
          c.useCases.order.getMyOrder,
          { userId: user.userId, invoiceNumber: params.invoiceNumber },
          contextOf(request),
        );
        return { data };
      },
      {
        requireUser: true,
        params: invoiceParams,
        response: { 200: dataEnvelope(myOrderDetailSchema), ...errorResponses },
      },
    );
};

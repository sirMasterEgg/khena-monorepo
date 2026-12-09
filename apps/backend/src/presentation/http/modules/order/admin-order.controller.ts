import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { adminSessionPlugin } from "../../plugins/admin-session.plugin";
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
import { idParams } from "../access/access.schemas";
import {
  adminOrderDetailSchema,
  adminOrderListItemSchema,
  orderStatusSchema,
  paymentStatusSchema,
} from "./order.schemas";

const day = t.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" });

export const adminOrderController = (c: Container) => {
  const uc = c.useCases.order;
  return new Elysia({ name: "admin-order-controller", prefix: "/admin/orders" })
    .use(adminSessionPlugin(c))
    .get(
      "/",
      async ({ query, request }) => {
        const result = await runAction(
          c.logger,
          uc.listAdminOrders,
          {
            ...toPageQuery(query),
            status: query.status,
            paymentStatus: query.paymentStatus,
            search: query.search,
            dateFrom: query.dateFrom,
            dateTo: query.dateTo,
          },
          contextOf(request),
        );
        return toListBody(result, (item) => item);
      },
      {
        requirePermission: "order.read",
        query: t.Object({
          ...paginationQuery,
          status: t.Optional(orderStatusSchema),
          paymentStatus: t.Optional(paymentStatusSchema),
          search: t.Optional(t.String({ maxLength: 100 })),
          dateFrom: t.Optional(day),
          dateTo: t.Optional(day),
        }),
        response: { 200: listEnvelope(adminOrderListItemSchema), ...errorResponses },
      },
    )
    .get(
      "/:id",
      async ({ params, request }) => {
        const data = await runAction(
          c.logger,
          uc.getAdminOrder,
          { id: params.id },
          contextOf(request),
        );
        return { data };
      },
      {
        requirePermission: "order.read",
        params: idParams,
        response: { 200: dataEnvelope(adminOrderDetailSchema), ...errorResponses },
      },
    )
    .patch(
      "/:id/status",
      async ({ params, body, request }) => {
        const data = await runAction(
          c.logger,
          uc.updateOrderStatus,
          { id: params.id, ...body },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return { data };
      },
      {
        requirePermission: "order.update",
        parse: "json",
        params: idParams,
        body: t.Object({
          status: orderStatusSchema,
          trackingNumber: t.Optional(t.Union([t.String({ maxLength: 100 }), t.Null()])),
          adminNote: t.Optional(t.Union([t.String({ maxLength: 1000 }), t.Null()])),
        }),
        response: { 200: dataEnvelope(adminOrderDetailSchema), ...errorResponses },
      },
    );
};

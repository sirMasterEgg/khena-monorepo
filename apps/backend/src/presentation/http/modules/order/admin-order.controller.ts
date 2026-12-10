import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { BusinessRuleError } from "../../../../domain/shared/errors";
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
  adminOrderStatsSchema,
  createManualOrderBody,
  markPackedBody,
  orderChannelSchema,
  orderInvoiceSchema,
  orderShippingLabelSchema,
  orderSortSchema,
  orderStatusFilterSchema,
  orderStatusSchema,
  paymentStatusSchema,
  shippingQuoteSchema,
  updateOrderDetailsBody,
  variantSearchItemSchema,
} from "./order.schemas";

const day = t.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" });
const idsQuery = t.Object({ ids: t.String({ maxLength: 3000 }) });

/** "id1,id2" → ["id1","id2"]; entri kosong dibuang. */
function parseIds(raw: string): string[] {
  return raw
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
}

/** "SKU-A:2,SKU-B:1" → [{ sku, quantity }]. */
function parseItems(raw: string): { sku: string; quantity: number }[] {
  return raw
    .split(",")
    .filter((part) => part.trim().length > 0)
    .map((part) => {
      const [sku, qty] = part.split(":");
      const quantity = Number(qty);
      if (!sku?.trim() || !Number.isInteger(quantity)) {
        throw new BusinessRuleError("invalid items");
      }
      return { sku: sku.trim(), quantity };
    });
}

export const adminOrderController = (c: Container) => {
  const uc = c.useCases.order;
  return (
    new Elysia({ name: "admin-order-controller", prefix: "/admin/orders" })
      .use(adminSessionPlugin(c))
      .get(
        "/",
        async ({ query, request }) => {
          const result = await runAction(
            c.logger,
            uc.listAdminOrders,
            {
              ...toPageQuery(query),
              channel: query.channel,
              status: query.status,
              paymentStatus: query.paymentStatus,
              search: query.search,
              dateFrom: query.dateFrom,
              dateTo: query.dateTo,
              sort: query.sort,
            },
            contextOf(request),
          );
          return toListBody(result, (item) => item);
        },
        {
          requirePermission: "order.read",
          query: t.Object({
            ...paginationQuery,
            channel: t.Optional(orderChannelSchema),
            status: t.Optional(orderStatusFilterSchema),
            paymentStatus: t.Optional(paymentStatusSchema),
            search: t.Optional(t.String({ maxLength: 100 })),
            dateFrom: t.Optional(day),
            dateTo: t.Optional(day),
            sort: t.Optional(orderSortSchema),
          }),
          response: { 200: listEnvelope(adminOrderListItemSchema), ...errorResponses },
        },
      )
      // Route statis didaftarkan sebelum "/:id" supaya tidak tertangkap parameter.
      .get(
        "/stats",
        async ({ request }) => ({
          data: await runAction(c.logger, uc.stats, undefined, contextOf(request)),
        }),
        {
          requirePermission: "order.read",
          response: { 200: dataEnvelope(adminOrderStatsSchema), ...errorResponses },
        },
      )
      .get(
        "/bulk",
        async ({ query, request }) => {
          const csv = await runAction(
            c.logger,
            uc.exportCsv,
            { ids: parseIds(query.ids) },
            contextOf(request),
          );
          // Respons sukses berupa file dikecualikan dari envelope (00 §4.3, K29).
          return new Response(csv, {
            headers: {
              "Content-Type": "text/csv; charset=utf-8",
              "Content-Disposition": `attachment; filename="orders-${Date.now()}.csv"`,
            },
          });
        },
        { requirePermission: "order.read", query: idsQuery },
      )
      .get(
        "/invoice",
        async ({ query, request }) => ({
          data: await runAction(
            c.logger,
            uc.invoices,
            { ids: parseIds(query.ids) },
            contextOf(request),
          ),
        }),
        {
          requirePermission: "order.read",
          query: idsQuery,
          response: { 200: dataEnvelope(t.Array(orderInvoiceSchema)), ...errorResponses },
        },
      )
      .get(
        "/shipping-label",
        async ({ query, request }) => ({
          data: await runAction(
            c.logger,
            uc.shippingLabels,
            { ids: parseIds(query.ids) },
            contextOf(request),
          ),
        }),
        {
          requirePermission: "order.read",
          query: idsQuery,
          response: { 200: dataEnvelope(t.Array(orderShippingLabelSchema)), ...errorResponses },
        },
      )
      .get(
        "/shipping-cost",
        async ({ query, request }) => ({
          data: await runAction(
            c.logger,
            uc.calculateShipping,
            { postalCode: query.postalCode, items: parseItems(query.items) },
            contextOf(request),
          ),
        }),
        {
          requirePermission: "order.create",
          query: t.Object({
            postalCode: t.String({ pattern: "^[0-9]{5}$" }),
            items: t.String({ minLength: 1, maxLength: 2000 }),
          }),
          response: { 200: dataEnvelope(shippingQuoteSchema), ...errorResponses },
        },
      )
      .get(
        "/product-variants",
        async ({ query, request }) => ({
          data: await runAction(
            c.logger,
            uc.searchVariants,
            { search: query.search },
            contextOf(request),
          ),
        }),
        {
          requirePermission: "order.create",
          query: t.Object({ search: t.Optional(t.String({ maxLength: 100 })) }),
          response: { 200: dataEnvelope(t.Array(variantSearchItemSchema)), ...errorResponses },
        },
      )
      .post(
        "/",
        async ({ body, request, set }) => {
          const data = await runAction(c.logger, uc.createManual, body, contextOf(request), {
            entityId: (x) => x.id,
          });
          set.status = 201;
          return { data };
        },
        {
          requirePermission: "order.create",
          parse: "json",
          body: createManualOrderBody,
          response: { 201: dataEnvelope(adminOrderDetailSchema), ...errorResponses },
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
        "/:id",
        async ({ params, body, request }) => {
          const data = await runAction(
            c.logger,
            uc.updateDetails,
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
          body: updateOrderDetailsBody,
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
      )
      .patch(
        "/:id/mark-as-packed",
        async ({ params, body, request }) => {
          const data = await runAction(
            c.logger,
            uc.markPacked,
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
          body: markPackedBody,
          response: { 200: dataEnvelope(adminOrderDetailSchema), ...errorResponses },
        },
      )
  );
};

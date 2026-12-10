import { PURCHASE_ORDER_STATUSES } from "@khena/shared";
import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { adminSessionPlugin } from "../../plugins/admin-session.plugin";
import { contextOf } from "../../request-state";
import { runAction } from "../../run-action";
import {
  dataEnvelope,
  errorResponses,
  listEnvelope,
  literalUnion,
  paginationQuery,
  toListBody,
  toPageQuery,
} from "../../schemas/common";
import { idParams } from "../access/access.schemas";
import { toPurchaseOrderDto, toPurchaseOrderListItemDto } from "./purchase-order.mapper";

const nullableString = t.Union([t.String(), t.Null()]);
const statusSchema = literalUnion(PURCHASE_ORDER_STATUSES);
const isoDate = t.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" });

const itemBody = t.Object({
  variantId: t.String({ format: "uuid" }),
  quantity: t.Integer({ minimum: 1, maximum: 100000 }),
  unitCost: t.Integer({ minimum: 0, maximum: 1_000_000_000 }),
});

const itemSchema = t.Object({
  variantId: t.String(),
  sku: t.String(),
  productName: t.String(),
  colorName: nullableString,
  quantity: t.Number(),
  unitCost: t.Number(),
  subtotal: t.Number(),
});

const purchaseOrderSchema = t.Object({
  id: t.String(),
  invoiceNumber: t.String(),
  supplierId: t.String(),
  supplierName: t.String(),
  orderDate: t.String(),
  expectedDeliveryDate: nullableString,
  status: statusSchema,
  totalAmount: t.Number(),
  note: nullableString,
  receivedAt: nullableString,
  products: t.Array(itemSchema),
  createdAt: t.String(),
  createdBy: t.String(),
  updatedAt: t.String(),
  updatedBy: t.String(),
});

const listItemSchema = t.Object({
  id: t.String(),
  invoiceNumber: t.String(),
  supplierId: t.String(),
  supplierName: t.String(),
  orderDate: t.String(),
  expectedDeliveryDate: nullableString,
  totalItems: t.Number(),
  totalAmount: t.Number(),
  status: statusSchema,
});

const statsSchema = t.Object({
  onOrder: t.Number(),
  onOrderValue: t.Number(),
  totalSuppliers: t.Number(),
});

const headerFields = {
  supplierId: t.String({ format: "uuid" }),
  orderDate: isoDate,
  expectedDeliveryDate: t.Optional(t.Union([isoDate, t.Null()])),
  note: t.Optional(t.Union([t.String({ maxLength: 5000 }), t.Null()])),
};

export const adminPurchaseOrderController = (c: Container) => {
  const uc = c.useCases.purchasing;
  return (
    new Elysia({ name: "admin-purchase-order-controller", prefix: "/admin/purchase-orders" })
      .use(adminSessionPlugin(c))
      .post(
        "/",
        async ({ body, request, status }) => {
          const created = await runAction(
            c.logger,
            uc.createPurchaseOrder,
            body,
            contextOf(request),
            { entityId: (x) => x.id },
          );
          return status(201, { data: toPurchaseOrderDto(created) });
        },
        {
          requirePermission: "purchase_order.create",
          parse: "json",
          body: t.Object({ ...headerFields, products: t.Array(itemBody, { minItems: 1 }) }),
          response: { 201: dataEnvelope(purchaseOrderSchema), ...errorResponses },
        },
      )
      // Statis didaftarkan sebelum "/:id" supaya "draft" dan "stats" tidak tertangkap parameter.
      .post(
        "/draft",
        async ({ body, request, status }) => {
          const created = await runAction(
            c.logger,
            uc.createPurchaseOrderDraft,
            body,
            contextOf(request),
            { entityId: (x) => x.id },
          );
          return status(201, { data: toPurchaseOrderDto(created) });
        },
        {
          requirePermission: "purchase_order.create",
          parse: "json",
          body: t.Object({ ...headerFields, products: t.Optional(t.Array(itemBody)) }),
          response: { 201: dataEnvelope(purchaseOrderSchema), ...errorResponses },
        },
      )
      .get(
        "/stats",
        async ({ request }) => ({
          data: await runAction(c.logger, uc.purchaseOrderStats, undefined, contextOf(request)),
        }),
        {
          requirePermission: "purchase_order.read",
          response: { 200: dataEnvelope(statsSchema), ...errorResponses },
        },
      )
      .get(
        "/",
        async ({ query, request }) => {
          const result = await runAction(
            c.logger,
            uc.listPurchaseOrders,
            { ...toPageQuery(query), search: query.search, status: query.status },
            contextOf(request),
          );
          return toListBody(result, toPurchaseOrderListItemDto);
        },
        {
          requirePermission: "purchase_order.read",
          query: t.Object({
            ...paginationQuery,
            search: t.Optional(t.String({ maxLength: 100 })),
            status: t.Optional(statusSchema),
          }),
          response: { 200: listEnvelope(listItemSchema), ...errorResponses },
        },
      )
      .get(
        "/:id",
        async ({ params, request }) => ({
          data: toPurchaseOrderDto(
            await runAction(c.logger, uc.getPurchaseOrder, { id: params.id }, contextOf(request)),
          ),
        }),
        {
          requirePermission: "purchase_order.read",
          params: idParams,
          response: { 200: dataEnvelope(purchaseOrderSchema), ...errorResponses },
        },
      )
      .patch(
        "/:id",
        async ({ params, body, request }) => {
          const updated = await runAction(
            c.logger,
            uc.updatePurchaseOrder,
            { id: params.id, ...body },
            contextOf(request),
            { entityId: (x) => x.id },
          );
          return { data: toPurchaseOrderDto(updated) };
        },
        {
          requirePermission: "purchase_order.update",
          parse: "json",
          params: idParams,
          body: t.Object(
            {
              supplierId: t.Optional(t.String({ format: "uuid" })),
              orderDate: t.Optional(isoDate),
              expectedDeliveryDate: t.Optional(t.Union([isoDate, t.Null()])),
              note: t.Optional(t.Union([t.String({ maxLength: 5000 }), t.Null()])),
              status: t.Optional(statusSchema),
              products: t.Optional(t.Array(itemBody, { minItems: 1 })),
            },
            { minProperties: 1 },
          ),
          response: { 200: dataEnvelope(purchaseOrderSchema), ...errorResponses },
        },
      )
      .delete(
        "/:id",
        async ({ params, request }) => ({
          data: await runAction(
            c.logger,
            uc.deletePurchaseOrder,
            { id: params.id },
            contextOf(request),
            { entityId: (x) => x.id },
          ),
        }),
        {
          requirePermission: "purchase_order.delete",
          params: idParams,
          response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
        },
      )
  );
};

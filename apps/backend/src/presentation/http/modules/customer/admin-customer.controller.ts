import { CUSTOMER_SEGMENT_FILTERS, CUSTOMER_SEGMENTS, CUSTOMER_SORTS } from "@khena/shared";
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
  paginationMeta,
  paginationQuery,
  toListBody,
  toPageQuery,
} from "../../schemas/common";
import { idParams } from "../access/access.schemas";
import { adminOrderListItemSchema } from "../order/order.schemas";
import { toCustomerDetailDto, toCustomerDto, toCustomerListItemDto } from "./customer.mapper";

const nullableString = t.Union([t.String(), t.Null()]);
const segmentSchema = literalUnion(CUSTOMER_SEGMENTS);

const customerDtoSchema = t.Object({
  id: t.String(),
  name: t.String(),
  email: t.String(),
  phone: t.String(),
  totalOrder: t.Number(),
  lifetimeValue: t.Number(),
  lastOrderAt: nullableString,
  joinedAt: t.String(),
  internalNotes: nullableString,
  createdAt: t.String(),
  updatedAt: t.String(),
});

const customerListItemSchema = t.Object({
  id: t.String(),
  name: t.String(),
  email: t.String(),
  phone: t.String(),
  totalOrder: t.Number(),
  lifetimeValue: t.Number(),
  lastOrderAt: nullableString,
  joinedAt: t.String(),
  segment: segmentSchema,
});

const customerDetailSchema = t.Object({
  id: t.String(),
  name: t.String(),
  email: t.String(),
  phone: t.String(),
  joinedAt: t.String(),
  internalNotes: nullableString,
  totalOrders: t.Number(),
  lifetimeValue: t.Number(),
  averageOrder: t.Number(),
  segment: segmentSchema,
  orders: t.Object({ items: t.Array(adminOrderListItemSchema), meta: paginationMeta }),
});

const statsSchema = t.Object({
  totalCustomers: t.Number(),
  vipCustomers: t.Number(),
  newThisMonth: t.Number(),
  avgLifetimeValue: t.Number(),
});

// Sama dengan backend lama: huruf di awal; digit dengan "+" opsional dan pemisah strip/spasi.
const name = t.String({ pattern: "^[a-zA-Z][a-zA-Z .,'-]*$", minLength: 1, maxLength: 255 });
const email = t.String({ format: "email", maxLength: 320 });
const phone = t.String({ pattern: "^\\+?[0-9][0-9 -]{6,18}$", maxLength: 20 });

export const adminCustomerController = (c: Container) => {
  const uc = c.useCases.customer;
  return (
    new Elysia({ name: "admin-customer-controller", prefix: "/admin/customers" })
      .use(adminSessionPlugin(c))
      .post(
        "/",
        async ({ body, request, status }) => {
          const created = await runAction(c.logger, uc.createCustomer, body, contextOf(request), {
            entityId: (x) => x.id,
          });
          return status(201, { data: toCustomerDto(created) });
        },
        {
          requirePermission: "customer.create",
          parse: "json",
          body: t.Object({ name, email, phone }),
          response: { 201: dataEnvelope(customerDtoSchema), ...errorResponses },
        },
      )
      .get(
        "/",
        async ({ query, request }) => {
          const result = await runAction(
            c.logger,
            uc.listCustomers,
            {
              ...toPageQuery(query),
              search: query.search,
              segment: query.segment,
              sort: query.sort,
              dir: query.orderDir,
            },
            contextOf(request),
          );
          return toListBody(result, toCustomerListItemDto);
        },
        {
          requirePermission: "customer.read",
          query: t.Object({
            ...paginationQuery,
            search: t.Optional(t.String({ maxLength: 100 })),
            segment: t.Optional(literalUnion(CUSTOMER_SEGMENT_FILTERS)),
            sort: t.Optional(literalUnion(CUSTOMER_SORTS)),
            orderDir: t.Optional(literalUnion(["asc", "desc"] as const)),
          }),
          response: { 200: listEnvelope(customerListItemSchema), ...errorResponses },
        },
      )
      // Route statis didaftarkan sebelum "/:id" supaya tidak tertangkap parameter.
      .get(
        "/bulk",
        async ({ request }) => {
          const csv = await runAction(
            c.logger,
            uc.exportCustomersCsv,
            undefined,
            contextOf(request),
          );
          // Respons sukses berupa file dikecualikan dari envelope (00 §4.3, K29).
          return new Response(csv, {
            headers: {
              "Content-Type": "text/csv; charset=utf-8",
              "Content-Disposition": `attachment; filename="customers-${Date.now()}.csv"`,
            },
          });
        },
        { requirePermission: "customer.read" },
      )
      .get(
        "/stats",
        async ({ request }) => ({
          data: await runAction(c.logger, uc.customerStats, undefined, contextOf(request)),
        }),
        {
          requirePermission: "customer.read",
          response: { 200: dataEnvelope(statsSchema), ...errorResponses },
        },
      )
      .get(
        "/:id",
        async ({ params, query, request }) => ({
          data: toCustomerDetailDto(
            await runAction(
              c.logger,
              uc.getCustomer,
              { id: params.id, ordersPage: query.ordersPage ?? 1 },
              contextOf(request),
            ),
          ),
        }),
        {
          requirePermission: "customer.read",
          params: idParams,
          query: t.Object({ ordersPage: t.Optional(t.Numeric({ minimum: 1 })) }),
          response: { 200: dataEnvelope(customerDetailSchema), ...errorResponses },
        },
      )
      .patch(
        "/:id",
        async ({ params, body, request }) => ({
          data: toCustomerDto(
            await runAction(
              c.logger,
              uc.updateCustomer,
              { id: params.id, ...body },
              contextOf(request),
              { entityId: (x) => x.id },
            ),
          ),
        }),
        {
          requirePermission: "customer.update",
          parse: "json",
          params: idParams,
          body: t.Object(
            {
              name: t.Optional(name),
              email: t.Optional(email),
              phone: t.Optional(phone),
              internalNotes: t.Optional(t.Union([t.String({ maxLength: 5000 }), t.Null()])),
            },
            { minProperties: 1 },
          ),
          response: { 200: dataEnvelope(customerDtoSchema), ...errorResponses },
        },
      )
  );
};

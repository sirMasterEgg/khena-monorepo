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
import { readCsvUpload } from "../catalog/csv-upload";
import {
  createPosOrderBody,
  deliveryDaySchema,
  deliveryStatsSchema,
  logMarketplaceOrderBody,
  marketplaceImportResultSchema,
  marketplaceOrderSchema,
  marketplaceStatsSchema,
  overdueDeliverySchema,
  posOrderSchema,
} from "./channel.schemas";
import { variantSearchItemSchema } from "./order.schemas";

/** POS kasir (`/admin/pos`). */
export const adminPosController = (c: Container) =>
  new Elysia({ name: "admin-pos-controller", prefix: "/admin/pos" })
    .use(adminSessionPlugin(c))
    .post(
      "/",
      async ({ body, request, set }) => {
        const data = await runAction(c.logger, c.useCases.pos.create, body, contextOf(request), {
          entityId: (x) => x.id,
        });
        set.status = 201;
        return { data };
      },
      {
        requirePermission: "pos.create",
        parse: "json",
        body: createPosOrderBody,
        response: { 201: dataEnvelope(posOrderSchema), ...errorResponses },
      },
    )
    .get(
      "/product-variants",
      async ({ query, request }) => ({
        data: await runAction(
          c.logger,
          c.useCases.order.searchVariants,
          { search: query.search },
          contextOf(request),
        ),
      }),
      {
        requirePermission: "pos.read",
        query: t.Object({ search: t.Optional(t.String({ maxLength: 100 })) }),
        response: { 200: dataEnvelope(t.Array(variantSearchItemSchema)), ...errorResponses },
      },
    );

/** Jadwal pengiriman (`/admin/deliveries`). */
export const adminDeliveryController = (c: Container) => {
  const uc = c.useCases.delivery;
  return new Elysia({ name: "admin-delivery-controller", prefix: "/admin/deliveries" })
    .use(adminSessionPlugin(c))
    .get(
      "/stats",
      async ({ request }) => ({
        data: await runAction(c.logger, uc.stats, undefined, contextOf(request)),
      }),
      {
        requirePermission: "delivery.read",
        response: { 200: dataEnvelope(deliveryStatsSchema), ...errorResponses },
      },
    )
    .get(
      "/overdue",
      async ({ request }) => ({
        data: await runAction(c.logger, uc.overdue, undefined, contextOf(request)),
      }),
      {
        requirePermission: "delivery.read",
        response: { 200: dataEnvelope(t.Array(overdueDeliverySchema)), ...errorResponses },
      },
    )
    .get(
      "/",
      async ({ query, request }) => ({
        data: await runAction(
          c.logger,
          uc.list,
          { weekStart: query.weekStart },
          contextOf(request),
        ),
      }),
      {
        requirePermission: "delivery.read",
        query: t.Object({
          weekStart: t.Optional(t.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" })),
        }),
        response: { 200: dataEnvelope(t.Array(deliveryDaySchema)), ...errorResponses },
      },
    );
};

/** Penjualan marketplace (`/admin/marketplace`). */
export const adminMarketplaceController = (c: Container) => {
  const uc = c.useCases.marketplace;
  return (
    new Elysia({ name: "admin-marketplace-controller", prefix: "/admin/marketplace" })
      .use(adminSessionPlugin(c))
      .get(
        "/template",
        async ({ request }) => {
          const csv = await runAction(c.logger, uc.template, undefined, contextOf(request));
          // Respons sukses berupa file dikecualikan dari envelope (00 §4.3, K29).
          return new Response(csv, {
            headers: {
              "Content-Type": "text/csv; charset=utf-8",
              "Content-Disposition": 'attachment; filename="marketplace-template.csv"',
            },
          });
        },
        { requirePermission: "marketplace.read" },
      )
      // Pencarian varian untuk form catat order: cukup marketplace.create (tanpa pos.read).
      .get(
        "/product-variants",
        async ({ query, request }) => ({
          data: await runAction(
            c.logger,
            c.useCases.order.searchVariants,
            { search: query.search },
            contextOf(request),
          ),
        }),
        {
          requirePermission: "marketplace.create",
          query: t.Object({ search: t.Optional(t.String({ maxLength: 100 })) }),
          response: { 200: dataEnvelope(t.Array(variantSearchItemSchema)), ...errorResponses },
        },
      )
      .get(
        "/stats",
        async ({ request }) => ({
          data: await runAction(c.logger, uc.stats, undefined, contextOf(request)),
        }),
        {
          requirePermission: "marketplace.read",
          response: { 200: dataEnvelope(marketplaceStatsSchema), ...errorResponses },
        },
      )
      .get(
        "/orders",
        async ({ query, request }) => {
          const result = await runAction(
            c.logger,
            uc.list,
            { ...toPageQuery(query), marketplace: query.marketplace },
            contextOf(request),
          );
          return toListBody(result, (item) => item);
        },
        {
          requirePermission: "marketplace.read",
          query: t.Object({
            ...paginationQuery,
            marketplace: t.Optional(t.String({ maxLength: 50 })),
          }),
          response: { 200: listEnvelope(marketplaceOrderSchema), ...errorResponses },
        },
      )
      .post(
        "/log",
        async ({ body, request, set }) => {
          const data = await runAction(c.logger, uc.log, body, contextOf(request), {
            entityId: (x) => x.id,
          });
          set.status = 201;
          return { data };
        },
        {
          requirePermission: "marketplace.create",
          parse: "json",
          body: logMarketplaceOrderBody,
          response: { 201: dataEnvelope(marketplaceOrderSchema), ...errorResponses },
        },
      )
      .post(
        "/import",
        async ({ body, request }) => ({
          data: await runAction(
            c.logger,
            uc.importCsv,
            { text: await readCsvUpload(body.file) },
            contextOf(request),
          ),
        }),
        {
          requirePermission: "marketplace.create",
          body: t.Object({ file: t.File() }),
          response: { 200: dataEnvelope(marketplaceImportResultSchema), ...errorResponses },
        },
      )
      .delete(
        "/orders/:id",
        async ({ params, request }) => ({
          data: await runAction(c.logger, uc.delete, { id: params.id }, contextOf(request), {
            entityId: (x) => x.id,
          }),
        }),
        {
          requirePermission: "marketplace.delete",
          params: idParams,
          response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
        },
      )
  );
};

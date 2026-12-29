import {
  STOCK_ACTIVITY_SOURCES,
  STOCK_ADJUSTMENT_TYPES,
  STOCK_MOVEMENT_REASONS,
  STOCK_REORDER_STATUSES,
  type StockActivityItemDto,
} from "@khena/shared";
import { Elysia, t } from "elysia";
import type { StockActivityView } from "../../../../application/catalog/stock-report-use-cases";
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
import { readCsvUpload } from "./csv-upload";

const nullableString = t.Union([t.String(), t.Null()]);

const adjustmentResultSchema = t.Object({
  id: t.String(),
  sku: t.String(),
  adjustmentType: literalUnion(STOCK_ADJUSTMENT_TYPES),
  quantity: t.Number(),
  stockBefore: t.Number(),
  stockAfter: t.Number(),
  reason: nullableString,
});

const bulkResultSchema = t.Object({
  total: t.Number(),
  successCount: t.Number(),
  failedCount: t.Number(),
  results: t.Array(
    t.Object({
      row: t.Number(),
      sku: t.String(),
      status: t.Union([t.Literal("success"), t.Literal("failed")]),
      error: t.Optional(t.String()),
    }),
  ),
});

const statsSchema = t.Object({
  totalSku: t.Number(),
  totalInventory: t.Number(),
  totalOutOfStock: t.Number(),
  totalRunningLow: t.Number(),
  totalUpdatesToday: t.Number(),
  stockValue: t.Number(),
});

const activityItemSchema = t.Object({
  id: t.String(),
  source: literalUnion(STOCK_ACTIVITY_SOURCES),
  sku: t.String(),
  productName: t.String(),
  quantity: t.Number(),
  reasonCode: literalUnion(STOCK_MOVEMENT_REASONS),
  reason: nullableString,
  by: t.String(),
  byName: t.String(),
  timestamp: t.String(),
});

const reorderItemSchema = t.Object({
  id: t.String(),
  name: t.String(),
  sku: t.String(),
  imageUrl: nullableString,
  inStock: t.Number(),
  reorderAt: t.Number(),
  status: literalUnion(STOCK_REORDER_STATUSES),
});

const skuStatusSchema = t.Object({
  id: t.String(),
  sku: t.String(),
  name: t.String(),
  inStock: t.Number(),
});

/** SYSTEM = semua alasan selain penyesuaian manual (aturan 13 Keputusan). */
function toActivityDto(row: StockActivityView): StockActivityItemDto {
  return {
    id: row.id,
    source: row.reason === "adjustment" ? "ADJUSTMENT" : "SYSTEM",
    sku: row.sku,
    productName: row.productName,
    quantity: row.quantity,
    reasonCode: row.reason,
    reason: row.note,
    by: row.createdBy,
    byName: row.createdByName,
    timestamp: row.createdAt.toISOString(),
  };
}

export const adminStockController = (c: Container) => {
  const uc = c.useCases.stock;
  return (
    new Elysia({ name: "admin-stock-controller", prefix: "/admin/stocks" })
      .use(adminSessionPlugin(c))
      // Route statis didaftarkan sebelum "/:sku/status" supaya tidak tertangkap parameter.
      .get(
        "/bulk-adjustments/example",
        async ({ request }) => {
          const csv = await runAction(c.logger, uc.bulkExample, undefined, contextOf(request));
          // Respons sukses berupa file dikecualikan dari envelope (00 §4.3, K29).
          return new Response(csv, {
            headers: {
              "Content-Type": "text/csv; charset=utf-8",
              "Content-Disposition": 'attachment; filename="stock-adjustments-example.csv"',
            },
          });
        },
        { requirePermission: "stock.read" },
      )
      .post(
        "/bulk-adjustments",
        async ({ body, request }) => {
          const data = await runAction(
            c.logger,
            uc.bulkAdjust,
            await readCsvUpload(body.file),
            contextOf(request),
          );
          return { data };
        },
        {
          requirePermission: "stock.create",
          body: t.Object({ file: t.File() }),
          response: { 200: dataEnvelope(bulkResultSchema), ...errorResponses },
        },
      )
      .post(
        "/adjustments",
        async ({ body, request, status }) => {
          const data = await runAction(c.logger, uc.adjustBySku, body, contextOf(request), {
            entityId: (x) => x.id,
          });
          return status(201, { data });
        },
        {
          requirePermission: "stock.create",
          parse: "json",
          body: t.Object({
            sku: t.String({ minLength: 1, maxLength: 64 }),
            adjustmentType: literalUnion(STOCK_ADJUSTMENT_TYPES),
            quantity: t.Integer({ minimum: 1, maximum: 100000 }),
            reason: t.Optional(t.String({ maxLength: 500 })),
          }),
          response: { 201: dataEnvelope(adjustmentResultSchema), ...errorResponses },
        },
      )
      .get(
        "/adjustments/activity",
        async ({ query, request }) => {
          const result = await runAction(
            c.logger,
            uc.activity,
            { ...toPageQuery(query), source: query.source },
            contextOf(request),
          );
          return toListBody(result, toActivityDto);
        },
        {
          requirePermission: "stock.read",
          query: t.Object({
            ...paginationQuery,
            source: t.Optional(literalUnion(STOCK_ACTIVITY_SOURCES)),
          }),
          response: { 200: listEnvelope(activityItemSchema), ...errorResponses },
        },
      )
      .get(
        "/stats",
        async ({ request }) => ({
          data: await runAction(c.logger, uc.stats, undefined, contextOf(request)),
        }),
        {
          requirePermission: "stock.read",
          response: { 200: dataEnvelope(statsSchema), ...errorResponses },
        },
      )
      .get(
        "/reorder-list",
        async ({ query, request }) => {
          const result = await runAction(
            c.logger,
            uc.reorderList,
            { ...toPageQuery(query), status: query.status },
            contextOf(request),
          );
          return toListBody(result, (item) => item);
        },
        {
          requirePermission: "stock.read",
          query: t.Object({
            ...paginationQuery,
            status: t.Optional(literalUnion(STOCK_REORDER_STATUSES)),
          }),
          response: { 200: listEnvelope(reorderItemSchema), ...errorResponses },
        },
      )
      .get(
        "/:sku/status",
        async ({ params, request }) => ({
          data: await runAction(c.logger, uc.skuStatus, { sku: params.sku }, contextOf(request)),
        }),
        {
          requirePermission: "stock.read",
          params: t.Object({ sku: t.String({ minLength: 1, maxLength: 64 }) }),
          response: { 200: dataEnvelope(skuStatusSchema), ...errorResponses },
        },
      )
  );
};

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
import {
  adminVariantDtoSchema,
  idParams,
  stockLevelSchema,
  stockMovementDtoSchema,
  variantVisibilitySchema,
} from "./catalog.schemas";
import { toAdminVariantDto, toStockMovementDto } from "./product.mapper";

export const adminVariantController = (c: Container) => {
  const uc = c.useCases.catalog;
  return new Elysia({ name: "admin-variant-controller", prefix: "/admin/variants" })
    .use(adminSessionPlugin(c))
    .patch(
      "/:id",
      async ({ params, body, request }) => {
        const variant = await runAction(
          c.logger,
          uc.updateVariant,
          { id: params.id, ...body },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return { data: toAdminVariantDto(variant) };
      },
      {
        requirePermission: "product.update",
        parse: "json",
        params: idParams,
        body: t.Object(
          {
            // SKU dipakai order, ledger, dan integrasi luar sehingga tidak boleh berubah. Properti ekstra
            // biasanya dibuang diam-diam oleh Elysia (normalize), jadi `sku` ditolak eksplisit.
            sku: t.Optional(t.Never({ error: "sku cannot be changed" })),
            colorId: t.Optional(t.Union([t.String({ format: "uuid" }), t.Null()])),
            price: t.Optional(t.Integer({ minimum: 1, maximum: 1_000_000_000 })),
            discountPercent: t.Optional(
              t.Union([t.Integer({ minimum: 0, maximum: 99 }), t.Null()]),
            ),
            capitalPrice: t.Optional(t.Integer({ minimum: 0, maximum: 1_000_000_000 })),
            marketplacePrice: t.Optional(
              t.Union([t.Integer({ minimum: 1, maximum: 1_000_000_000 }), t.Null()]),
            ),
            visibility: t.Optional(variantVisibilitySchema),
            sortOrder: t.Optional(t.Integer({ minimum: 0, maximum: 100000 })),
          },
          { minProperties: 1 },
        ),
        response: { 200: dataEnvelope(adminVariantDtoSchema), ...errorResponses },
      },
    )
    .delete(
      "/:id",
      async ({ params, request }) => {
        const data = await runAction(
          c.logger,
          uc.deleteVariant,
          { id: params.id },
          contextOf(request),
          {
            entityId: (x) => x.id,
          },
        );
        return { data };
      },
      {
        requirePermission: "product.update",
        params: idParams,
        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
      },
    )
    .post(
      "/:id/stock-adjustments",
      async ({ params, body, request, status }) => {
        const data = await runAction(
          c.logger,
          uc.adjustStock,
          { variantId: params.id, ...body },
          contextOf(request),
          { entityId: (x) => x.variantId },
        );
        return status(201, { data });
      },
      {
        requirePermission: "stock.create",
        parse: "json",
        params: idParams,
        body: t.Object({
          quantity: t.Integer({ minimum: -100000, maximum: 100000 }),
          note: t.String({ minLength: 3, maxLength: 500 }),
        }),
        response: { 201: dataEnvelope(stockLevelSchema), ...errorResponses },
      },
    )
    .get(
      "/:id/stock-movements",
      async ({ params, query, request }) => {
        const result = await runAction(
          c.logger,
          uc.listStockMovements,
          { variantId: params.id, ...toPageQuery(query) },
          contextOf(request),
        );
        return toListBody(result, toStockMovementDto);
      },
      {
        requirePermission: "stock.read",
        params: idParams,
        query: t.Object({ ...paginationQuery }),
        response: { 200: listEnvelope(stockMovementDtoSchema), ...errorResponses },
      },
    );
};

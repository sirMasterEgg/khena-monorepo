import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { PRODUCT_SORT_FIELDS } from "../../../../domain/catalog/product.repository";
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
import {
  adminProductDetailDtoSchema,
  adminProductListItemDtoSchema,
  adminVariantDtoSchema,
  idParams,
  productImportResultDtoSchema,
  productStatsDtoSchema,
  productStatusSchema,
  searchQuery,
} from "./catalog.schemas";
import { readCsvUpload } from "./csv-upload";
import {
  toAdminProductDetailDto,
  toAdminProductListItemDto,
  toAdminVariantDto,
} from "./product.mapper";
import { productVariantBody, variantBody, variantUpsertBody } from "./variant.body-schemas";

const nullableInt = (min: number, max: number) =>
  t.Optional(t.Union([t.Integer({ minimum: min, maximum: max }), t.Null()]));

const uuid = t.String({ format: "uuid" });
const dimension = t.Object({
  widthCm: t.Optional(t.Union([t.Integer({ minimum: 1, maximum: 100000 }), t.Null()])),
  depthCm: t.Optional(t.Union([t.Integer({ minimum: 1, maximum: 100000 }), t.Null()])),
  heightCm: t.Optional(t.Union([t.Integer({ minimum: 1, maximum: 100000 }), t.Null()])),
  weightGrams: t.Optional(t.Union([t.Integer({ minimum: 1, maximum: 1_000_000 }), t.Null()])),
  mediaId: t.Optional(t.Union([uuid, t.Null()])),
});

const extraFields = {
  productDimension: t.Optional(dimension),
  boxDimension: t.Optional(dimension),
  careInstructionIds: t.Optional(t.Array(uuid, { maxItems: 50 })),
  mediaIds: t.Optional(t.Array(uuid, { maxItems: 50 })),
};

const productFields = {
  name: t.String({ minLength: 2, maxLength: 200 }),
  slug: t.String({ minLength: 1, maxLength: 120 }),
  baseSku: t.String({ minLength: 1, maxLength: 40 }),
  description: t.String({ maxLength: 20000 }),
  materials: t.Optional(t.Union([t.String({ maxLength: 2000 }), t.Null()])),
  status: productStatusSchema,
  weightGrams: t.Integer({ minimum: 1, maximum: 1_000_000 }),
  depthCm: nullableInt(1, 100000),
  widthCm: nullableInt(1, 100000),
  heightCm: nullableInt(1, 100000),
  minStockAlert: t.Optional(t.Integer({ minimum: 0, maximum: 1_000_000 })),
};

export const adminProductController = (c: Container) => {
  const uc = c.useCases.catalog;
  return new Elysia({ name: "admin-product-controller", prefix: "/admin/products" })
    .use(adminSessionPlugin(c))
    .get(
      "/",
      async ({ query, request }) => {
        const result = await runAction(
          c.logger,
          uc.listProducts,
          {
            ...toPageQuery(query),
            search: query.search,
            categoryId: query.categoryId,
            status: query.status,
            sort: query.sort,
            order: query.order,
          },
          contextOf(request),
        );
        return toListBody(result, toAdminProductListItemDto);
      },
      {
        requirePermission: "product.read",
        query: t.Object({
          ...paginationQuery,
          ...searchQuery,
          categoryId: t.Optional(t.String({ format: "uuid" })),
          status: t.Optional(productStatusSchema),
          sort: t.Optional(literalUnion(PRODUCT_SORT_FIELDS)),
          order: t.Optional(literalUnion(["asc", "desc"] as const)),
        }),
        response: { 200: listEnvelope(adminProductListItemDtoSchema), ...errorResponses },
      },
    )
    .get(
      "/stats",
      async ({ request }) => ({
        data: await runAction(c.logger, uc.productStats, undefined, contextOf(request)),
      }),
      {
        requirePermission: "product.read",
        response: { 200: dataEnvelope(productStatsDtoSchema), ...errorResponses },
      },
    )
    .get(
      "/bulk",
      async ({ request }) => {
        const csv = await runAction(c.logger, uc.exportProductsCsv, undefined, contextOf(request));
        // Respons sukses berupa file dikecualikan dari envelope (00 §4.3, K29).
        return new Response(csv, {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="products.csv"',
          },
        });
      },
      { requirePermission: "product.read" },
    )
    .post(
      "/bulk",
      async ({ body, request }) => {
        const summary = await runAction(
          c.logger,
          uc.importProductsCsv,
          await readCsvUpload(body.file),
          contextOf(request),
        );
        return { data: summary };
      },
      {
        requirePermission: "product.create",
        body: t.Object({ file: t.File() }),
        response: { 200: dataEnvelope(productImportResultDtoSchema), ...errorResponses },
      },
    )
    .get(
      "/:id",
      async ({ params, request }) => {
        const detail = await runAction(
          c.logger,
          uc.getProduct,
          { id: params.id },
          contextOf(request),
        );
        return { data: toAdminProductDetailDto(detail, c.storage) };
      },
      {
        requirePermission: "product.read",
        params: idParams,
        response: { 200: dataEnvelope(adminProductDetailDtoSchema), ...errorResponses },
      },
    )
    .post(
      "/",
      async ({ body, request, status }) => {
        const detail = await runAction(c.logger, uc.createProduct, body, contextOf(request), {
          entityId: (x) => x.product.id,
        });
        return status(201, { data: toAdminProductDetailDto(detail, c.storage) });
      },
      {
        requirePermission: "product.create",
        parse: "json",
        body: t.Object({
          ...productFields,
          ...extraFields,
          weightGrams: t.Optional(productFields.weightGrams),
          slug: t.Optional(productFields.slug),
          categoryId: uuid,
          collectionId: t.Optional(t.Union([uuid, t.Null()])),
          variants: t.Array(productVariantBody, { minItems: 1, maxItems: 50 }),
        }),
        response: { 201: dataEnvelope(adminProductDetailDtoSchema), ...errorResponses },
      },
    )
    .post(
      "/:id/duplicate",
      async ({ params, body, request, status }) => {
        const detail = await runAction(
          c.logger,
          uc.duplicateProduct,
          { sourceId: params.id, ...body },
          contextOf(request),
          { entityId: (x) => x.product.id },
        );
        return status(201, { data: toAdminProductDetailDto(detail, c.storage) });
      },
      {
        requirePermission: "product.create",
        parse: "json",
        params: idParams,
        body: t.Object({
          name: t.String({ minLength: 1, maxLength: 200 }),
          baseSku: t.String({ minLength: 1, maxLength: 40 }),
        }),
        response: { 201: dataEnvelope(adminProductDetailDtoSchema), ...errorResponses },
      },
    )
    .patch(
      "/:id",
      async ({ params, body, request }) => {
        const detail = await runAction(
          c.logger,
          uc.updateProduct,
          { id: params.id, ...body },
          contextOf(request),
          { entityId: (x) => x.product.id },
        );
        return { data: toAdminProductDetailDto(detail, c.storage) };
      },
      {
        requirePermission: "product.update",
        parse: "json",
        params: idParams,
        body: t.Object(
          {
            categoryId: t.Optional(t.String({ format: "uuid" })),
            name: t.Optional(productFields.name),
            slug: t.Optional(productFields.slug),
            baseSku: t.Optional(productFields.baseSku),
            description: t.Optional(productFields.description),
            materials: productFields.materials,
            status: t.Optional(productFields.status),
            weightGrams: t.Optional(productFields.weightGrams),
            depthCm: productFields.depthCm,
            widthCm: productFields.widthCm,
            heightCm: productFields.heightCm,
            minStockAlert: productFields.minStockAlert,
            ...extraFields,
            variants: t.Optional(t.Array(variantUpsertBody, { minItems: 1, maxItems: 50 })),
          },
          { minProperties: 1 },
        ),
        response: { 200: dataEnvelope(adminProductDetailDtoSchema), ...errorResponses },
      },
    )
    .delete(
      "/:id",
      async ({ params, request }) => {
        const data = await runAction(
          c.logger,
          uc.deleteProduct,
          { id: params.id },
          contextOf(request),
          {
            entityId: (x) => x.id,
          },
        );
        return { data };
      },
      {
        requirePermission: "product.delete",
        params: idParams,
        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
      },
    )
    .post(
      "/:id/variants",
      async ({ params, body, request, status }) => {
        const variant = await runAction(
          c.logger,
          uc.createVariant,
          { productId: params.id, ...body },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return status(201, { data: toAdminVariantDto(variant) });
      },
      {
        requirePermission: "product.update",
        parse: "json",
        params: idParams,
        body: variantBody,
        response: { 201: dataEnvelope(adminVariantDtoSchema), ...errorResponses },
      },
    );
};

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
  adminProductDetailDtoSchema,
  adminProductListItemDtoSchema,
  adminVariantDtoSchema,
  idParams,
  productStatusSchema,
  searchQuery,
} from "./catalog.schemas";
import {
  toAdminProductDetailDto,
  toAdminProductListItemDto,
  toAdminVariantDto,
} from "./product.mapper";
import { variantBody } from "./variant.body-schemas";

const nullableInt = (min: number, max: number) =>
  t.Optional(t.Union([t.Integer({ minimum: min, maximum: max }), t.Null()]));

const productFields = {
  name: t.String({ minLength: 2, maxLength: 200 }),
  slug: t.String({ minLength: 1, maxLength: 120 }),
  baseSku: t.String({ minLength: 1, maxLength: 40 }),
  description: t.String({ maxLength: 20000 }),
  materials: t.Optional(t.Union([t.String({ maxLength: 2000 }), t.Null()])),
  status: productStatusSchema,
  weightGrams: t.Integer({ minimum: 1, maximum: 1_000_000 }),
  lengthCm: nullableInt(1, 100000),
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
        }),
        response: { 200: listEnvelope(adminProductListItemDtoSchema), ...errorResponses },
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
        return { data: toAdminProductDetailDto(detail) };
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
        return status(201, { data: toAdminProductDetailDto(detail) });
      },
      {
        requirePermission: "product.create",
        parse: "json",
        body: t.Object({
          ...productFields,
          slug: t.Optional(productFields.slug),
          categoryId: t.String({ format: "uuid" }),
          variants: t.Array(variantBody, { minItems: 1, maxItems: 50 }),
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
        return { data: toAdminProductDetailDto(detail) };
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
            lengthCm: productFields.lengthCm,
            widthCm: productFields.widthCm,
            heightCm: productFields.heightCm,
            minStockAlert: productFields.minStockAlert,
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

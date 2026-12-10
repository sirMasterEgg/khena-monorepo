import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { CATEGORY_SORT_FIELDS } from "../../../../domain/catalog/category.repository";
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
  categoryDtoSchema,
  categoryStatsDtoSchema,
  categoryStatusSchema,
  idParams,
  searchQuery,
} from "./catalog.schemas";
import { toCategoryDto } from "./category.mapper";

export const adminCategoryController = (c: Container) => {
  const uc = c.useCases.catalog;
  return new Elysia({ name: "admin-category-controller", prefix: "/admin/categories" })
    .use(adminSessionPlugin(c))
    .get(
      "/",
      async ({ query, request }) => {
        const result = await runAction(
          c.logger,
          uc.listCategories,
          {
            ...toPageQuery(query),
            search: query.search,
            status: query.status,
            roomTypeId: query.roomTypeId,
            sort: query.sort,
            order: query.order,
          },
          contextOf(request),
        );
        return toListBody(result, toCategoryDto);
      },
      {
        requirePermission: "category.read",
        query: t.Object({
          ...paginationQuery,
          ...searchQuery,
          status: t.Optional(categoryStatusSchema),
          roomTypeId: t.Optional(t.String({ format: "uuid" })),
          sort: t.Optional(literalUnion(CATEGORY_SORT_FIELDS)),
          order: t.Optional(literalUnion(["asc", "desc"] as const)),
        }),
        response: { 200: listEnvelope(categoryDtoSchema), ...errorResponses },
      },
    )
    .get(
      "/stats",
      async ({ request }) => {
        const stats = await runAction(c.logger, uc.categoryStats, undefined, contextOf(request));
        return { data: stats };
      },
      {
        requirePermission: "category.read",
        response: { 200: dataEnvelope(categoryStatsDtoSchema), ...errorResponses },
      },
    )
    .get(
      "/:id",
      async ({ params, request }) => {
        const category = await runAction(
          c.logger,
          uc.getCategory,
          { id: params.id },
          contextOf(request),
        );
        return { data: toCategoryDto(category) };
      },
      {
        requirePermission: "category.read",
        params: idParams,
        response: { 200: dataEnvelope(categoryDtoSchema), ...errorResponses },
      },
    )
    .post(
      "/",
      async ({ body, request, status }) => {
        const created = await runAction(c.logger, uc.createCategory, body, contextOf(request), {
          entityId: (x) => x.id,
        });
        return status(201, { data: toCategoryDto(created) });
      },
      {
        requirePermission: "category.create",
        parse: "json",
        body: t.Object({
          roomTypeId: t.String({ format: "uuid" }),
          name: t.String({ minLength: 2, maxLength: 120 }),
          slug: t.Optional(t.String({ maxLength: 120 })),
          status: categoryStatusSchema,
          sortOrder: t.Optional(t.Integer({ minimum: 0, maximum: 100000 })),
        }),
        response: { 201: dataEnvelope(categoryDtoSchema), ...errorResponses },
      },
    )
    .patch(
      "/:id",
      async ({ params, body, request }) => {
        const updated = await runAction(
          c.logger,
          uc.updateCategory,
          { id: params.id, ...body },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return { data: toCategoryDto(updated) };
      },
      {
        requirePermission: "category.update",
        parse: "json",
        params: idParams,
        body: t.Object(
          {
            roomTypeId: t.Optional(t.String({ format: "uuid" })),
            name: t.Optional(t.String({ minLength: 2, maxLength: 120 })),
            slug: t.Optional(t.String({ minLength: 1, maxLength: 120 })),
            status: t.Optional(categoryStatusSchema),
            sortOrder: t.Optional(t.Integer({ minimum: 0, maximum: 100000 })),
          },
          { minProperties: 1 },
        ),
        response: { 200: dataEnvelope(categoryDtoSchema), ...errorResponses },
      },
    )
    .delete(
      "/:id",
      async ({ params, request }) => {
        const data = await runAction(
          c.logger,
          uc.deleteCategory,
          { id: params.id },
          contextOf(request),
          {
            entityId: (x) => x.id,
          },
        );
        return { data };
      },
      {
        requirePermission: "category.delete",
        params: idParams,
        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
      },
    );
};

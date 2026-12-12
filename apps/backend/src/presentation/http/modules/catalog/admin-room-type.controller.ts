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
import { idParams, roomTypeDtoSchema, searchQuery } from "./catalog.schemas";
import { toRoomTypeDto } from "./taxonomy.mapper";

const name = t.String({ minLength: 2, maxLength: 120 });
const slug = t.String({ minLength: 1, maxLength: 120 });
const sortOrder = t.Integer({ minimum: 0, maximum: 100000 });

export const adminRoomTypeController = (c: Container) => {
  const uc = c.useCases.catalog;
  return new Elysia({ name: "admin-room-type-controller", prefix: "/admin/room-types" })
    .use(adminSessionPlugin(c))
    .get(
      "/",
      async ({ query, request }) => {
        const result = await runAction(
          c.logger,
          uc.listRoomTypes,
          { ...toPageQuery(query), search: query.search },
          contextOf(request),
        );
        return toListBody(result, toRoomTypeDto);
      },
      {
        // Form dan filter kategori butuh daftar room type.
        requireAnyPermission: ["room_type.read", "category.read"],
        query: t.Object({ ...paginationQuery, ...searchQuery }),
        response: { 200: listEnvelope(roomTypeDtoSchema), ...errorResponses },
      },
    )
    .post(
      "/",
      async ({ body, request, status }) => {
        const created = await runAction(c.logger, uc.createRoomType, body, contextOf(request), {
          entityId: (x) => x.id,
        });
        return status(201, { data: toRoomTypeDto({ ...created, categoryCount: 0 }) });
      },
      {
        requirePermission: "room_type.create",
        parse: "json",
        body: t.Object({ name, slug: t.Optional(slug), sortOrder: t.Optional(sortOrder) }),
        response: { 201: dataEnvelope(roomTypeDtoSchema), ...errorResponses },
      },
    )
    .patch(
      "/:id",
      async ({ params, body, request }) => {
        const updated = await runAction(
          c.logger,
          uc.updateRoomType,
          { id: params.id, ...body },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return { data: toRoomTypeDto({ ...updated, categoryCount: 0 }) };
      },
      {
        requirePermission: "room_type.update",
        parse: "json",
        params: idParams,
        body: t.Object(
          { name: t.Optional(name), slug: t.Optional(slug), sortOrder: t.Optional(sortOrder) },
          { minProperties: 1 },
        ),
        response: { 200: dataEnvelope(roomTypeDtoSchema), ...errorResponses },
      },
    )
    .delete(
      "/:id",
      async ({ params, request }) => {
        const data = await runAction(
          c.logger,
          uc.deleteRoomType,
          { id: params.id },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return { data };
      },
      {
        requirePermission: "room_type.delete",
        params: idParams,
        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
      },
    );
};

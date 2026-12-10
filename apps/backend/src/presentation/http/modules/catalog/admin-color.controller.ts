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
import { colorDtoSchema, idParams, searchQuery } from "./catalog.schemas";
import { toColorDto } from "./color.mapper";

const name = t.String({ minLength: 2, maxLength: 60 });
const hexCode = t.String({ minLength: 7, maxLength: 7 });
const nullableId = t.Union([t.String({ format: "uuid" }), t.Null()]);
const notes = t.Union([t.String({ maxLength: 500 }), t.Null()]);

export const adminColorController = (c: Container) => {
  const uc = c.useCases.catalog;
  return new Elysia({ name: "admin-color-controller", prefix: "/admin/colors" })
    .use(adminSessionPlugin(c))
    .get(
      "/",
      async ({ query, request }) => {
        const result = await runAction(
          c.logger,
          uc.listColors,
          { ...toPageQuery(query), search: query.search },
          contextOf(request),
        );
        return toListBody(result, (x) => toColorDto(x, c.storage));
      },
      {
        requirePermission: "color.read",
        query: t.Object({ ...paginationQuery, ...searchQuery }),
        response: { 200: listEnvelope(colorDtoSchema), ...errorResponses },
      },
    )
    .get(
      "/:id",
      async ({ params, request }) => {
        const color = await runAction(c.logger, uc.getColor, { id: params.id }, contextOf(request));
        return { data: toColorDto(color, c.storage) };
      },
      {
        requirePermission: "color.read",
        params: idParams,
        response: { 200: dataEnvelope(colorDtoSchema), ...errorResponses },
      },
    )
    .post(
      "/",
      async ({ body, request, status }) => {
        const created = await runAction(c.logger, uc.createColor, body, contextOf(request), {
          entityId: (x) => x.id,
        });
        return status(201, { data: toColorDto(created, c.storage) });
      },
      {
        requirePermission: "color.create",
        parse: "json",
        body: t.Object({
          name,
          hexCode,
          finishId: t.Optional(nullableId),
          swatchMediaId: t.Optional(nullableId),
          notes: t.Optional(notes),
        }),
        response: { 201: dataEnvelope(colorDtoSchema), ...errorResponses },
      },
    )
    .patch(
      "/:id",
      async ({ params, body, request }) => {
        const updated = await runAction(
          c.logger,
          uc.updateColor,
          { id: params.id, ...body },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return { data: toColorDto(updated, c.storage) };
      },
      {
        requirePermission: "color.update",
        parse: "json",
        params: idParams,
        body: t.Object(
          {
            name: t.Optional(name),
            hexCode: t.Optional(hexCode),
            finishId: t.Optional(nullableId),
            swatchMediaId: t.Optional(nullableId),
            notes: t.Optional(notes),
          },
          { minProperties: 1 },
        ),
        response: { 200: dataEnvelope(colorDtoSchema), ...errorResponses },
      },
    )
    .delete(
      "/:id",
      async ({ params, request }) => {
        const data = await runAction(
          c.logger,
          uc.deleteColor,
          { id: params.id },
          contextOf(request),
          {
            entityId: (x) => x.id,
          },
        );
        return { data };
      },
      {
        requirePermission: "color.delete",
        params: idParams,
        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
      },
    );
};

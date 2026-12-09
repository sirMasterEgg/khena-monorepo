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
import { idParams, roleSchema, searchQuery } from "./access.schemas";

export const adminRoleController = (c: Container) =>
  new Elysia({ name: "admin-role-controller", prefix: "/admin/roles" })
    .use(adminSessionPlugin(c))
    .get(
      "/",
      async ({ request, query }) => {
        const result = await runAction(
          c.logger,
          c.useCases.access.listRoles,
          { ...toPageQuery(query), search: query.search },
          contextOf(request),
        );
        return toListBody(result, (item) => item);
      },
      {
        requirePermission: "role.read",
        query: t.Object({ ...paginationQuery, ...searchQuery }),
        response: { 200: listEnvelope(roleSchema), ...errorResponses },
      },
    )
    .get(
      "/:id",
      async ({ request, params }) => {
        const data = await runAction(
          c.logger,
          c.useCases.access.getRole,
          { id: params.id },
          contextOf(request),
        );
        return { data };
      },
      {
        requirePermission: "role.read",
        params: idParams,
        response: { 200: dataEnvelope(roleSchema), ...errorResponses },
      },
    )
    .post(
      "/",
      async ({ request, body, status }) => {
        const data = await runAction(
          c.logger,
          c.useCases.access.createRole,
          body,
          contextOf(request),
          {
            entityId: (role) => role.id,
          },
        );
        return status(201, { data });
      },
      {
        requirePermission: "role.create",
        body: t.Object({
          name: t.String({ minLength: 2, maxLength: 100 }),
          description: t.Optional(t.Union([t.String({ maxLength: 500 }), t.Null()])),
          permissions: t.Array(t.String(), { uniqueItems: true }),
        }),
        response: { 201: dataEnvelope(roleSchema), ...errorResponses },
      },
    )
    .patch(
      "/:id",
      async ({ request, params, body }) => {
        const data = await runAction(
          c.logger,
          c.useCases.access.updateRole,
          { id: params.id, ...body },
          contextOf(request),
          { entityId: (role) => role.id },
        );
        return { data };
      },
      {
        requirePermission: "role.update",
        params: idParams,
        body: t.Object(
          {
            name: t.Optional(t.String({ minLength: 2, maxLength: 100 })),
            description: t.Optional(t.Union([t.String({ maxLength: 500 }), t.Null()])),
            permissions: t.Optional(t.Array(t.String(), { uniqueItems: true })),
          },
          { minProperties: 1 },
        ),
        response: { 200: dataEnvelope(roleSchema), ...errorResponses },
      },
    )
    .delete(
      "/:id",
      async ({ request, params }) => {
        const data = await runAction(
          c.logger,
          c.useCases.access.deleteRole,
          { id: params.id },
          contextOf(request),
          {
            entityId: (result) => result.id,
          },
        );
        return { data };
      },
      {
        requirePermission: "role.delete",
        params: idParams,
        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
      },
    );

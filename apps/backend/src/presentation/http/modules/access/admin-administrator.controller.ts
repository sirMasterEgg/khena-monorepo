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
import { administratorSchema, idParams, searchQuery } from "./access.schemas";

const name = t.String({ minLength: 2, maxLength: 255 });
const email = t.String({ format: "email", maxLength: 320 });
const password = t.String({ minLength: 8, maxLength: 128 });
const roleId = t.String({ format: "uuid" });

export const adminAdministratorController = (c: Container) =>
  new Elysia({ name: "admin-administrator-controller", prefix: "/admin/administrators" })
    .use(adminSessionPlugin(c))
    .get(
      "/",
      async ({ request, query }) => {
        const result = await runAction(
          c.logger,
          c.useCases.access.listAdministrators,
          { ...toPageQuery(query), search: query.search, roleId: query.roleId },
          contextOf(request),
        );
        return toListBody(result, (item) => item);
      },
      {
        requirePermission: "administrator.read",
        query: t.Object({ ...paginationQuery, ...searchQuery, roleId: t.Optional(roleId) }),
        response: { 200: listEnvelope(administratorSchema), ...errorResponses },
      },
    )
    .get(
      "/:id",
      async ({ request, params }) => {
        const data = await runAction(
          c.logger,
          c.useCases.access.getAdministrator,
          { id: params.id },
          contextOf(request),
        );
        return { data };
      },
      {
        requirePermission: "administrator.read",
        params: idParams,
        response: { 200: dataEnvelope(administratorSchema), ...errorResponses },
      },
    )
    .post(
      "/",
      async ({ request, body, status }) => {
        const data = await runAction(
          c.logger,
          c.useCases.access.createAdministrator,
          body,
          contextOf(request),
          {
            entityId: (administrator) => administrator.id,
          },
        );
        return status(201, { data });
      },
      {
        requirePermission: "administrator.create",
        body: t.Object({ name, email, password, roleId }),
        response: { 201: dataEnvelope(administratorSchema), ...errorResponses },
      },
    )
    .patch(
      "/:id",
      async ({ request, params, body }) => {
        const data = await runAction(
          c.logger,
          c.useCases.access.updateAdministrator,
          { id: params.id, ...body },
          contextOf(request),
          { entityId: (administrator) => administrator.id },
        );
        return { data };
      },
      {
        requirePermission: "administrator.update",
        params: idParams,
        body: t.Object(
          {
            name: t.Optional(name),
            email: t.Optional(email),
            password: t.Optional(password),
            roleId: t.Optional(roleId),
          },
          { minProperties: 1 },
        ),
        response: { 200: dataEnvelope(administratorSchema), ...errorResponses },
      },
    )
    .delete(
      "/:id",
      async ({ request, params }) => {
        const data = await runAction(
          c.logger,
          c.useCases.access.deleteAdministrator,
          { id: params.id },
          contextOf(request),
          { entityId: (result) => result.id },
        );
        return { data };
      },
      {
        requirePermission: "administrator.delete",
        params: idParams,
        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
      },
    );

import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { adminSessionPlugin } from "../../plugins/admin-session.plugin";
import { contextOf } from "../../request-state";
import { runAction } from "../../run-action";
import {
  errorResponses,
  listEnvelope,
  paginationQuery,
  toListBody,
  toPageQuery,
} from "../../schemas/common";
import { permissionSchema } from "./access.schemas";

export const adminPermissionController = (c: Container) =>
  new Elysia({ name: "admin-permission-controller", prefix: "/admin/permissions" })
    .use(adminSessionPlugin(c))
    .get(
      "/",
      async ({ request, query }) => {
        const result = await runAction(
          c.logger,
          c.useCases.access.listPermissions,
          toPageQuery(query),
          contextOf(request),
        );
        return toListBody(result, (item) => item);
      },
      {
        requirePermission: "permission.read",
        query: t.Object({ ...paginationQuery }),
        response: { 200: listEnvelope(permissionSchema), ...errorResponses },
      },
    );

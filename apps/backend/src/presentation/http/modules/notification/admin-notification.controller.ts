import { NOTIFICATION_TYPES } from "@khena/shared";
import { Elysia, sse, t } from "elysia";
import type { CurrentAdmin } from "../../../../application/access/current-admin";
import type { NotificationViewer } from "../../../../application/notification/notification-use-cases";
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
} from "../../schemas/common";
import { idParams } from "../access/access.schemas";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

const notificationSchema = t.Object({
  id: t.String(),
  type: literalUnion(NOTIFICATION_TYPES),
  title: t.String(),
  body: t.String(),
  link: t.String(),
  createdAt: t.String(),
  readAt: t.Union([t.String(), t.Null()]),
});

/** Batas pandang dibentuk dari sesi, tidak pernah dari input klien. */
function viewerOf(current: CurrentAdmin): NotificationViewer {
  return {
    administratorId: current.administrator.id,
    permissions: current.permissions,
    adminCreatedAt: current.administrator.audit.createdAt,
  };
}

/** Notifikasi milik admin yang sedang login (K38). Tanpa permission khusus. */
export const adminNotificationController = (c: Container) => {
  const uc = c.useCases.notification;
  return new Elysia({ name: "admin-notification-controller", prefix: "/admin/notifications" })
    .use(adminSessionPlugin(c))
    .get(
      "/",
      async ({ query, request, currentAdmin }) => {
        const result = await runAction(
          c.logger,
          uc.list,
          {
            ...viewerOf(currentAdmin),
            page: query.page ?? 1,
            limit: query.limit ?? DEFAULT_LIMIT,
          },
          contextOf(request),
        );
        return toListBody(result, (row) => ({
          ...row,
          createdAt: row.createdAt.toISOString(),
          readAt: row.readAt?.toISOString() ?? null,
        }));
      },
      {
        requireAdmin: true,
        query: t.Object({
          page: paginationQuery.page,
          limit: t.Optional(t.Numeric({ minimum: 1, maximum: MAX_LIMIT, default: DEFAULT_LIMIT })),
        }),
        response: { 200: listEnvelope(notificationSchema), ...errorResponses },
      },
    )
    .get(
      "/summary",
      async ({ request, currentAdmin }) => ({
        data: await runAction(c.logger, uc.summary, viewerOf(currentAdmin), contextOf(request)),
      }),
      {
        requireAdmin: true,
        response: { 200: dataEnvelope(t.Object({ unread: t.Number() })), ...errorResponses },
      },
    )
    .post(
      "/read-all",
      async ({ request, currentAdmin }) => ({
        data: await runAction(c.logger, uc.markAllRead, viewerOf(currentAdmin), contextOf(request)),
      }),
      {
        requireAdmin: true,
        response: { 200: dataEnvelope(t.Object({ updated: t.Number() })), ...errorResponses },
      },
    )
    .post(
      "/:id/read",
      async ({ params, request, currentAdmin }) => {
        const result = await runAction(
          c.logger,
          uc.markRead,
          { viewer: viewerOf(currentAdmin), id: params.id },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return { data: { id: result.id, readAt: result.readAt.toISOString() } };
      },
      {
        requireAdmin: true,
        params: idParams,
        response: {
          200: dataEnvelope(t.Object({ id: t.String(), readAt: t.String() })),
          ...errorResponses,
        },
      },
    )
    .get(
      // Server-Sent Events: pengecualian envelope (00 §4.3). 401 sebelum stream tetap envelope.
      "/stream",
      async function* ({ request, currentAdmin, set }) {
        set.headers["cache-control"] = "no-cache";
        set.headers["x-accel-buffering"] = "no";
        const events = await runAction(
          c.logger,
          uc.stream,
          { scope: viewerOf(currentAdmin), signal: request.signal },
          contextOf(request),
        );
        // Isi notifikasi sengaja tidak dicatat ke log.
        for await (const item of events) {
          yield item.event === "ping"
            ? sse({ event: "ping", data: "" })
            : sse({ event: "notification", data: item.data });
        }
      },
      { requireAdmin: true },
    );
};

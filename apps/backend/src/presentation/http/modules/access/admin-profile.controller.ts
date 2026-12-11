import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { adminSessionPlugin } from "../../plugins/admin-session.plugin";
import { contextOf } from "../../request-state";
import { runAction } from "../../run-action";
import { dataEnvelope, errorResponses } from "../../schemas/common";
import { administratorName, meSchema } from "./access.schemas";

/** Profil admin yang sedang login (K37). Tanpa permission khusus; CSRF dipasang oleh guard. */
export const adminProfileController = (c: Container) =>
  new Elysia({ name: "admin-profile-controller", prefix: "/admin/profile" })
    .use(adminSessionPlugin(c))
    .patch(
      "/",
      async ({ request, body, currentAdmin }) => {
        const data = await runAction(
          c.logger,
          c.useCases.access.updateMyProfile,
          // Id diambil dari sesi; field lain di body dibuang oleh skema.
          { administratorId: currentAdmin.administrator.id, name: body.name },
          contextOf(request),
          { entityId: (me) => me.id },
        );
        return { data };
      },
      {
        requireAdmin: true,
        body: t.Object({ name: administratorName }),
        response: { 200: dataEnvelope(meSchema), ...errorResponses },
      },
    );

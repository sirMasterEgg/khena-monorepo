import { Elysia } from "elysia";
import type { Container } from "../../../../container";
import { adminSessionPlugin, CSRF_COOKIE } from "../../plugins/admin-session.plugin";
import { contextOf } from "../../request-state";
import { runAction } from "../../run-action";
import { dataEnvelope, errorResponses } from "../../schemas/common";
import { csrfTokenSchema, meSchema } from "./access.schemas";

const CSRF_COOKIE_MAX_AGE = 60 * 60 * 24 * 14; // sama dengan umur sesi admin

/** Endpoint milik repo (memakai envelope) di bawah /api/admin/auth. Sisanya native better-auth. */
export const adminAuthController = (c: Container) =>
  new Elysia({ name: "admin-auth-controller", prefix: "/admin/auth" })
    .use(adminSessionPlugin(c))
    .get(
      "/me",
      async ({ request, currentAdmin }) => {
        const data = await runAction(
          c.logger,
          c.useCases.access.getMe,
          { current: currentAdmin },
          contextOf(request),
        );
        return { data };
      },
      { requireAdmin: true, response: { 200: dataEnvelope(meSchema), ...errorResponses } },
    )
    .get(
      "/csrf",
      async ({ request, currentAdmin, set }) => {
        const data = await runAction(
          c.logger,
          c.useCases.access.issueCsrfToken,
          { sessionId: currentAdmin.sessionId },
          contextOf(request),
        );
        // httpOnly: JS frontend tidak membaca cookie ini, tokennya dikirim di body (double submit).
        const attributes = [
          `${CSRF_COOKIE}=${data.csrfToken}`,
          "Path=/api/admin",
          "HttpOnly",
          `SameSite=${c.config.auth.cookieSameSite === "none" ? "None" : "Lax"}`,
          `Max-Age=${CSRF_COOKIE_MAX_AGE}`,
          ...(c.config.auth.cookieSecure ? ["Secure"] : []),
        ];
        set.headers["set-cookie"] = attributes.join("; ");
        return { data };
      },
      { requireAdmin: true, response: { 200: dataEnvelope(csrfTokenSchema), ...errorResponses } },
    );

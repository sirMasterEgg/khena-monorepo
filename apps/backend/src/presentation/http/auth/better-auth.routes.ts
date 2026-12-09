import { Elysia } from "elysia";
import type { Container } from "../../../container";
import { actorToString } from "../../../domain/shared/actor";
import { getRequestState, setRequestActor } from "../request-state";

type Scope = "user" | "admin";

const BASE_PATH: Record<Scope, string> = { user: "/api/auth", admin: "/api/admin/auth" };
// Endpoint yang butuh tahu siapa pelakunya, supaya log action memuat actor yang benar.
const ACTOR_PATHS = new Set(["/sign-out", "/change-password", "/update-user"]);

/**
 * Handler better-auth USER (/api/auth/*) dan ADMIN (/api/admin/auth/*).
 * TIDAK memakai .mount() (fakta terverifikasi di instruksi 01: prefix URL terpotong): .all()
 * meneruskan Request apa adanya, `parse: "none"` supaya body tidak dibaca Elysia lebih dulu.
 * Route spesifik GET /api/admin/auth/me dan /csrf (admin-auth.controller) tetap menang atas wildcard.
 */
export const betterAuthRoutes = (c: Container) =>
  new Elysia({ name: "better-auth-routes" })
    .all("/auth/*", ({ request }) => handleAuth(c, "user", request), { parse: "none" })
    .all("/admin/auth/*", ({ request }) => handleAuth(c, "admin", request), { parse: "none" });

async function handleAuth(c: Container, scope: Scope, request: Request): Promise<Response> {
  const startedAt = performance.now();
  const subPath = new URL(request.url).pathname.slice(BASE_PATH[scope].length) || "/";

  if (ACTOR_PATHS.has(subPath)) await identifyActor(c, scope, request);

  const response = await (scope === "user"
    ? c.auth.userHandler(request)
    : c.auth.adminHandler(request));

  // /get-session dipanggil sangat sering; request log tetap mencatatnya.
  if (subPath !== "/get-session") {
    await logAuthAction(c, scope, subPath, request, response, performance.now() - startedAt);
  }
  return response;
}

async function identifyActor(c: Container, scope: Scope, request: Request): Promise<void> {
  if (scope === "user") {
    const user = await c.auth.userSessions.read(request.headers);
    if (user) setRequestActor(request, { kind: "user", id: user.userId });
    return;
  }
  const current = await c.auth.adminResolver.resolve(request.headers);
  if (current) setRequestActor(request, { kind: "admin", id: current.administrator.id });
}

/** Nama action: auth.<scope>.<subpath>, mis. /sign-in/email → auth.admin.sign_in_email. */
export function authActionName(scope: Scope, subPath: string): string {
  return `auth.${scope}.${subPath.replace(/^\//, "").replace(/[/-]/g, "_")}`;
}

async function logAuthAction(
  c: Container,
  scope: Scope,
  subPath: string,
  request: Request,
  response: Response,
  durationMs: number,
): Promise<void> {
  const state = getRequestState(request);
  const fields: Record<string, unknown> = {
    type: "action",
    action: authActionName(scope, subPath),
    actor: actorToString(state.actor),
    requestId: state.requestId,
    outcome: response.ok ? "success" : "failure",
    durationMs: Math.round(durationMs * 100) / 100,
  };

  // Hanya field yang diperlukan yang dibaca dari body; token, cookie, dan password tidak dicatat.
  const body = await readJsonBody(response);
  if (response.ok) {
    const userId = extractUserId(body);
    if (userId && (subPath === "/sign-in/email" || subPath === "/sign-up/email")) {
      fields.entityId = userId;
    }
  } else {
    const code = typeof body?.code === "string" ? body.code : `HTTP_${response.status}`;
    fields.errorCode = code;
  }

  if (response.status >= 500) c.logger.error(fields, "action");
  else if (response.status >= 400) c.logger.warn(fields, "action");
  else c.logger.info(fields, "action");
}

async function readJsonBody(response: Response): Promise<Record<string, unknown> | null> {
  if (!response.headers.get("content-type")?.includes("json")) return null;
  try {
    const parsed: unknown = await response.clone().json();
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function extractUserId(body: Record<string, unknown> | null): string | undefined {
  const user = body?.user;
  if (typeof user === "object" && user !== null && "id" in user && typeof user.id === "string") {
    return user.id;
  }
  return undefined;
}

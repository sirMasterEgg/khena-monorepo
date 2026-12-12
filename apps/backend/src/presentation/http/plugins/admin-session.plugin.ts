import type { PermissionCode } from "@khena/shared";
import { type Context, Elysia } from "elysia";
import type { Container } from "../../../container";
import { errorBody } from "../error-status";
import { setRequestActor } from "../request-state";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Cookie CSRF admin (httpOnly). Dibaca guard dan di-set GET /api/admin/auth/csrf. */
export const CSRF_COOKIE = "khena-admin.csrf";

/** Nilai satu cookie dari header Cookie mentah. */
export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === name) return part.slice(separator + 1).trim();
  }
  return null;
}

/**
 * CSRF "signed double submit": header X-CSRF-Token harus sama persis dengan cookie CSRF,
 * dan tokennya valid untuk id sesi admin yang sedang login (bukan sesi orang lain).
 */
function csrfValid(c: Container, request: Request, sessionId: string): boolean {
  const headerToken = request.headers.get("x-csrf-token");
  const cookieToken = readCookie(request.headers.get("cookie"), CSRF_COOKIE);
  if (!headerToken || !cookieToken || headerToken !== cookieToken) return false;
  return c.auth.csrf.verify(headerToken, sessionId);
}

/** Sesi admin (401) → punya salah satu permission di `allowed` (403) → CSRF (403). */
const permissionGuard =
  (c: Container, allowed: readonly PermissionCode[]) =>
  async ({ request, status }: { request: Request; status: Context["status"] }) => {
    const current = await c.auth.adminResolver.resolve(request.headers);
    if (!current) return status(401, errorBody("UNAUTHORIZED", "unauthorized"));
    if (!allowed.some((code) => current.permissions.includes(code))) {
      return status(403, errorBody("FORBIDDEN", "forbidden"));
    }
    if (!SAFE_METHODS.has(request.method) && !csrfValid(c, request, current.sessionId)) {
      return status(403, errorBody("FORBIDDEN", "invalid csrf token"));
    }
    // Actor audit = administrators.id (bukan id akun login better-auth).
    setRequestActor(request, { kind: "admin", id: current.administrator.id });
    return { currentAdmin: current };
  };

/**
 * Guard admin. CSRF otomatis untuk method yang mengubah data, jadi tidak bisa lupa dipasang.
 * Urutan pemeriksaan: sesi (401) → permission (403) → CSRF (403).
 */
export const adminSessionPlugin = (c: Container) =>
  new Elysia({ name: "admin-session" }).macro({
    /** Admin login + permission tertentu. */
    requirePermission: (code: PermissionCode) => ({ resolve: permissionGuard(c, [code]) }),
    /** Admin login + minimal satu dari beberapa permission (endpoint yang dipakai lintas modul). */
    requireAnyPermission: (codes: PermissionCode[]) => ({ resolve: permissionGuard(c, codes) }),
    /** Admin login tanpa permission khusus (/me, /csrf). Aturan CSRF sama. */
    requireAdmin: (_enabled: true) => ({
      async resolve({ request, status }) {
        const current = await c.auth.adminResolver.resolve(request.headers);
        if (!current) return status(401, errorBody("UNAUTHORIZED", "unauthorized"));
        if (!SAFE_METHODS.has(request.method) && !csrfValid(c, request, current.sessionId)) {
          return status(403, errorBody("FORBIDDEN", "invalid csrf token"));
        }
        setRequestActor(request, { kind: "admin", id: current.administrator.id });
        return { currentAdmin: current };
      },
    }),
  });

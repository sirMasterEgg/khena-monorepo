import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import type { CaptchaVerifier } from "../../application/ports/captcha-verifier.port";
import type { PasswordHasher } from "../../application/ports/password-hasher.port";
import type { AppConfig } from "../config/env";
import type { Db } from "../db/client";
import {
  admin_auth_accounts,
  admin_auth_sessions,
  admin_auth_users,
  admin_auth_verifications,
} from "../db/schema";
import { requireCaptcha } from "./require-captcha";

/**
 * Endpoint better-auth yang boleh diakses untuk admin. `ctx.path` relatif
 * terhadap basePath. Endpoint lain (sign-up, update-user, change-email, reset
 * password, list/revoke session, dst.) dijawab 404.
 *
 * Sengaja whitelist di hooks.before, BUKAN `disabledPaths`: disabledPaths
 * hanya mencocokkan path persis, sehingga route berparameter
 * (/reset-password/:token, /callback/:id) lolos, dan endpoint baru dari
 * upgrade better-auth otomatis terbuka.
 */
export const ADMIN_ALLOWED_PATHS = new Set([
  "/sign-in/email",
  "/sign-out",
  "/get-session",
  "/change-password",
]);

/**
 * Auth ADMINISTRATOR (dashboard internal): instance better-auth KEDUA,
 * terpisah penuh dari auth user. Secret, cookie, tabel, basePath, dan
 * trustedOrigins-nya berbeda.
 *
 * Yang ditangani di sini hanya identitas login (email + password + sesi).
 * Data administrator (nama, email, role) tetap milik tabel `administrators`,
 * dan otorisasinya RBAC lewat guard di presentation.
 */
export function createAdminAuth(deps: {
  db: Db;
  config: AppConfig;
  hasher: PasswordHasher;
  captcha: CaptchaVerifier;
}) {
  const { db, config, hasher, captcha } = deps;
  return betterAuth({
    appName: "Khena Admin",
    secret: config.auth.adminSecret,
    baseURL: config.auth.baseUrl,
    // Absolut, karena server Elysia utama memakai prefix /api.
    basePath: "/api/admin/auth",
    trustedOrigins: [config.adminAppUrl],

    database: drizzleAdapter(db, {
      provider: "pg",
      // Key WAJIB nama tabel (= modelName), bukan nama model logis better-auth.
      schema: {
        admin_auth_users,
        admin_auth_sessions,
        admin_auth_accounts,
        admin_auth_verifications,
      },
    }),

    user: { modelName: "admin_auth_users" },
    session: {
      modelName: "admin_auth_sessions",
      expiresIn: 60 * 60 * 24 * 14, // 14 hari
      updateAge: 60 * 60 * 24, // perpanjang kalau sesi dipakai setelah 1 hari
    },
    account: { modelName: "admin_auth_accounts" },
    verification: { modelName: "admin_auth_verifications" },

    emailAndPassword: {
      enabled: true,
      // Admin dibuat lewat POST /api/admin/administrators (butuh permission), bukan daftar sendiri.
      disableSignUp: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      password: {
        hash: (password) => hasher.hash(password),
        verify: (data) => hasher.verify(data),
      },
    },

    advanced: {
      // Cookie admin: `khena-admin.session_token`. WAJIB beda dari auth user supaya
      // tidak saling menimpa (keduanya di-set oleh domain API yang sama).
      cookiePrefix: "khena-admin",
      database: { generateId: () => Bun.randomUUIDv7() },
      defaultCookieAttributes: {
        sameSite: config.auth.cookieSameSite,
        secure: config.auth.cookieSecure,
      },
    },

    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (!ADMIN_ALLOWED_PATHS.has(ctx.path)) throw new APIError("NOT_FOUND");
        // Satu-satunya endpoint admin yang bisa dipanggil tanpa sesi (K66).
        if (ctx.path === "/sign-in/email") await requireCaptcha(captcha, ctx.headers);
      }),
    },
  });
}

export type AdminAuth = ReturnType<typeof createAdminAuth>;

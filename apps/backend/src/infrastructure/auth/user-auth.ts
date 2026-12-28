import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { CAPTCHA_TOKEN_HEADER } from "@khena/shared";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import type { UserAccountPolicy } from "../../application/account/user-account.policy";
import type { CaptchaVerifier } from "../../application/ports/captcha-verifier.port";
import type { AppLogger } from "../../application/ports/logger.port";
import type { Mailer } from "../../application/ports/mailer.port";
import {
  CaptchaFailedError,
  CaptchaUnavailableError,
  DomainError,
} from "../../domain/shared/errors";
import type { AppConfig } from "../config/env";
import type { Db } from "../db/client";
import { auth_accounts, auth_sessions, auth_users, auth_verifications } from "../db/schema";
import { buildResetPasswordEmail, sendResetEmail } from "./reset-password-email";

/** `ctx.path` relatif terhadap basePath. Endpoint lain dijawab 404 (alasan whitelist: lihat admin-auth.ts). */
export const USER_ALLOWED_PATHS = new Set([
  "/sign-up/email",
  "/sign-in/email",
  "/sign-out",
  "/get-session",
  "/update-user",
  "/change-password",
  // Lupa password: minta tautan, buka tautan dari email (GET, redirect ke webclient), set password baru.
  "/request-password-reset",
  "/reset-password/:token",
  "/reset-password",
]);

/** Endpoint yang bisa dipanggil tanpa login dan sering disasar bot (K62). */
const CAPTCHA_PATHS = new Set(["/sign-up/email", "/sign-in/email", "/request-password-reset"]);

/**
 * Policy melempar DomainError (bebas dari urusan HTTP). Penerjemahan ke APIError terjadi di
 * sini, di batas library. Hanya DomainError yang jadi 4xx: error lain (koneksi DB putus, dll.)
 * dilempar ulang supaya jadi 500 dan detail internalnya tidak bocor ke client.
 */
function toApiError(error: unknown): never {
  if (error instanceof CaptchaFailedError)
    throw new APIError("FORBIDDEN", { code: error.code, message: error.message });
  if (error instanceof CaptchaUnavailableError)
    throw new APIError("SERVICE_UNAVAILABLE", { code: error.code, message: error.message });
  if (error instanceof DomainError) {
    throw new APIError(error.code === "UNAUTHORIZED" ? "UNAUTHORIZED" : "BAD_REQUEST", {
      message: error.message,
    });
  }
  throw error;
}

/**
 * Auth USER (pengguna webclient). Terpisah total dari auth admin: secret, cookie
 * (`khena.session_token`), tabel, basePath, dan trustedOrigins berbeda.
 */
export function createUserAuth(deps: {
  db: Db;
  config: AppConfig;
  policy: UserAccountPolicy;
  mailer: Mailer;
  logger: AppLogger;
  captcha: CaptchaVerifier;
}) {
  const { db, config, policy, mailer, logger, captcha } = deps;
  return betterAuth({
    appName: "Khena",
    secret: config.auth.userSecret,
    baseURL: config.auth.baseUrl,
    basePath: "/api/auth",
    trustedOrigins: [config.appPublicUrl],

    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { auth_users, auth_sessions, auth_accounts, auth_verifications },
    }),

    user: {
      modelName: "auth_users",
      additionalFields: {
        // Wajib saat sign-up, boleh diubah lewat /update-user. Validasi dan keunikan: UserAccountPolicy.
        phone: { type: "string", required: true, input: true },
      },
    },
    session: {
      modelName: "auth_sessions",
      expiresIn: 60 * 60 * 24 * 7, // 7 hari
      updateAge: 60 * 60 * 24,
    },
    account: { modelName: "auth_accounts" },
    verification: { modelName: "auth_verifications" },

    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
      requireEmailVerification: false,
      // Tautan reset dikirim lewat port Mailer. Token ada di `url`: jangan pernah dicatat ke logger.
      sendResetPassword: async ({ user, url }) => {
        // Sengaja TIDAK di-await: better-auth menunggu callback ini sebelum menjawab, sehingga
        // lamanya pengiriman akan membocorkan alamat mana yang terdaftar.
        void sendResetEmail({ mailer, logger }, buildResetPasswordEmail(user.email, url));
      },
    },

    advanced: {
      cookiePrefix: "khena",
      database: { generateId: () => Bun.randomUUIDv7() },
      defaultCookieAttributes: {
        sameSite: config.auth.cookieSameSite,
        secure: config.auth.cookieSecure,
      },
    },

    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (!USER_ALLOWED_PATHS.has(ctx.path)) throw new APIError("NOT_FOUND");

        // `ctx.path` adalah route yang cocok, bukan URL mentah: variasi URL tidak bisa melewati ini.
        if (CAPTCHA_PATHS.has(ctx.path)) {
          await captcha.verify(ctx.headers?.get(CAPTCHA_TOKEN_HEADER) ?? null).catch(toApiError);
        }

        if (ctx.path === "/sign-up/email") {
          const normalized = await policy.validateSignUp(ctx.body).catch(toApiError);
          return { context: { ...ctx, body: { ...ctx.body, ...normalized } } };
        }

        // better-auth sendiri hanya memeriksa panjang: aturan huruf + angka ditegakkan di sini,
        // supaya tidak bisa dilewati dengan memanggil API langsung (K48).
        if (ctx.path === "/reset-password" || ctx.path === "/change-password") {
          const body = ctx.body as { newPassword?: unknown } | undefined;
          try {
            policy.validateNewPassword(body?.newPassword);
          } catch (error) {
            toApiError(error);
          }
        }

        if (ctx.path === "/update-user") {
          // Hook berjalan sebelum session middleware endpoint, jadi sesi diambil manual
          // untuk mengecualikan user itu sendiri saat cek keunikan telepon.
          const session = await getSessionFromCtx(ctx);
          if (!session) throw new APIError("UNAUTHORIZED");
          const normalized = await policy
            .validateProfileUpdate(ctx.body, session.user.id)
            .catch(toApiError);
          return { context: { ...ctx, body: { ...ctx.body, ...normalized } } };
        }
      }),
    },
  });
}

export type UserAuth = ReturnType<typeof createUserAuth>;

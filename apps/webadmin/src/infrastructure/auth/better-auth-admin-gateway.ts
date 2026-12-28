import { CAPTCHA_TOKEN_HEADER, type CsrfTokenDto, type MeDto } from "@khena/shared";
import { createAuthClient } from "better-auth/client";
import type { AuthGateway } from "../../application/ports/auth-gateway.port";
import { AppError, isAppError } from "../../application/shared/app-error";
import { env } from "../config/env";
import { getData } from "../http/api-client";
import { csrfStore } from "../http/csrf-store";

/** Gateway auth admin: better-auth client (cookie sesi) + endpoint repo untuk /me dan /csrf. */
export class BetterAuthAdminGateway implements AuthGateway {
  private readonly client = createAuthClient({
    baseURL: env.apiBaseUrl,
    basePath: "/api/admin/auth",
    fetchOptions: { credentials: "include" },
  });

  async signIn(email: string, password: string, captchaToken: string): Promise<void> {
    const { error } = await this.client.signIn.email(
      { email, password },
      { headers: { [CAPTCHA_TOKEN_HEADER]: captchaToken } },
    );
    if (error) {
      if (error.code === "INVALID_EMAIL_OR_PASSWORD") {
        throw new AppError(401, "UNAUTHORIZED", "invalid email or password");
      }
      if (error.code === "CAPTCHA_FAILED" || error.code === "CAPTCHA_UNAVAILABLE") {
        throw new AppError(error.status ?? 403, error.code, "captcha verification failed");
      }
      throw new AppError(error.status ?? 400, "BAD_REQUEST", "sign in failed");
    }
    await this.refreshCsrf();
  }

  async signOut(): Promise<void> {
    await this.client.signOut();
    csrfStore.clear();
  }

  async changePassword(input: {
    currentPassword: string;
    newPassword: string;
    revokeOtherSessions: boolean;
  }): Promise<void> {
    const { error } = await this.client.changePassword(input);
    if (error) {
      throw new AppError(
        error.status ?? 400,
        error.code === "INVALID_PASSWORD" ? "BAD_REQUEST" : "BAD_REQUEST",
        error.code === "INVALID_PASSWORD" ? "invalid current password" : "change password failed",
      );
    }
    // Sesi diganti kalau sesi lain dicabut: token CSRF lama tidak berlaku lagi.
    if (input.revokeOtherSessions) await this.refreshCsrf();
  }

  async getMe(): Promise<MeDto | null> {
    try {
      return await getData<MeDto>("/admin/auth/me");
    } catch (error) {
      if (isAppError(error) && error.status === 401) return null;
      throw error;
    }
  }

  async refreshCsrf(): Promise<void> {
    const { csrfToken } = await getData<CsrfTokenDto>("/admin/auth/csrf");
    csrfStore.set(csrfToken);
  }
}

import { CAPTCHA_TOKEN_HEADER } from "@khena/shared";
import { inferAdditionalFields } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import type { UserAuthGateway, UserProfile } from "../../application/ports/user-auth-gateway.port";
import { AppError } from "../../application/shared/app-error";
import { env } from "../config/env";

type AuthError = { status?: number; code?: string; message?: string } | null;

/** Error better-auth → AppError; pesan dari backend dipertahankan (mis. "phone already exists"). */
function toAppError(error: NonNullable<AuthError>): AppError {
  const message = (error.message ?? "request failed").toLowerCase();
  if (error.code === "CAPTCHA_FAILED" || error.code === "CAPTCHA_UNAVAILABLE")
    return new AppError(error.status ?? 403, error.code, message);
  if (error.code === "INVALID_EMAIL_OR_PASSWORD")
    return new AppError(401, "UNAUTHORIZED", "invalid email or password");
  // Kode better-auth: USER_ALREADY_EXISTS (varian lama) / USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL.
  if (error.code?.startsWith("USER_ALREADY_EXISTS"))
    return new AppError(409, "CONFLICT", "user already exists");
  if (error.code === "INVALID_TOKEN") return new AppError(400, "BAD_REQUEST", "invalid token");
  if (error.code === "INVALID_PASSWORD")
    return new AppError(400, "BAD_REQUEST", "invalid current password");
  if (error.status === 401) return new AppError(401, "UNAUTHORIZED", message);
  if (message.includes("already exists")) return new AppError(409, "CONFLICT", message);
  return new AppError(error.status ?? 400, "BAD_REQUEST", message);
}

const withCaptcha = (token: string) => ({ headers: { [CAPTCHA_TOKEN_HEADER]: token } });

const authClient = createAuthClient({
  baseURL: env.apiBaseUrl,
  basePath: "/api/auth",
  fetchOptions: { credentials: "include" },
  // Supaya field tambahan `phone` dikenali tipe signUp/updateUser.
  plugins: [inferAdditionalFields({ user: { phone: { type: "string", required: true } } })],
});

export class BetterAuthUserGateway implements UserAuthGateway {
  useSession() {
    const { data, isPending } = authClient.useSession();
    const user: UserProfile | null = data
      ? { id: data.user.id, name: data.user.name, email: data.user.email, phone: data.user.phone }
      : null;
    return { user, isPending };
  }

  async signUp(
    input: { name: string; email: string; phone: string; password: string },
    captchaToken: string,
  ) {
    const { error } = await authClient.signUp.email(input, withCaptcha(captchaToken));
    if (error) throw toAppError(error);
  }

  async signIn(email: string, password: string, captchaToken: string) {
    const { error } = await authClient.signIn.email({ email, password }, withCaptcha(captchaToken));
    if (error) throw toAppError(error);
  }

  async signOut() {
    await authClient.signOut();
  }

  async updateProfile(input: { name?: string; phone?: string }) {
    const { error } = await authClient.updateUser(input);
    if (error) throw toAppError(error);
  }

  async changePassword(input: {
    currentPassword: string;
    newPassword: string;
    revokeOtherSessions: boolean;
  }) {
    const { error } = await authClient.changePassword(input);
    if (error) throw toAppError(error);
  }

  async requestPasswordReset(email: string, redirectTo: string, captchaToken: string) {
    const { error } = await authClient.requestPasswordReset(
      { email, redirectTo },
      withCaptcha(captchaToken),
    );
    if (error) throw toAppError(error);
  }

  async resetPassword(token: string, newPassword: string) {
    const { error } = await authClient.resetPassword({ token, newPassword });
    if (error) throw toAppError(error);
  }
}

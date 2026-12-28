import { CAPTCHA_TOKEN_HEADER } from "@khena/shared";
import { APIError } from "better-auth/api";
import type { CaptchaVerifier } from "../../application/ports/captcha-verifier.port";
import { CaptchaFailedError, CaptchaUnavailableError } from "../../domain/shared/errors";

/** Dipakai `hooks.before` auth user dan admin. Error domain diterjemahkan ke APIError di batas library. */
export async function requireCaptcha(
  captcha: CaptchaVerifier,
  headers: Headers | undefined,
): Promise<void> {
  try {
    await captcha.verify(headers?.get(CAPTCHA_TOKEN_HEADER) ?? null);
  } catch (error) {
    if (error instanceof CaptchaFailedError)
      throw new APIError("FORBIDDEN", { code: error.code, message: error.message });
    if (error instanceof CaptchaUnavailableError)
      throw new APIError("SERVICE_UNAVAILABLE", { code: error.code, message: error.message });
    throw error;
  }
}

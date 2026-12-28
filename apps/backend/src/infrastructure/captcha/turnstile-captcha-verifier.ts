import type { CaptchaVerifier } from "../../application/ports/captcha-verifier.port";
import type { AppLogger } from "../../application/ports/logger.port";
import { CaptchaFailedError, CaptchaUnavailableError } from "../../domain/shared/errors";

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
/** Batas panjang token menurut dokumentasi Turnstile. */
const MAX_TOKEN_LENGTH = 2048;
/** Kode yang berarti konfigurasi atau layanan bermasalah, bukan pengunjung yang ditolak. */
const SERVICE_ERRORS = new Set(["missing-input-secret", "invalid-input-secret", "internal-error"]);

export interface TurnstileConfig {
  secretKey: string;
  timeoutMs: number;
}

/** Cloudflare Turnstile siteverify. Token dan secret tidak pernah dicatat. `fetchFn` bisa diganti di test. */
export class TurnstileCaptchaVerifier implements CaptchaVerifier {
  constructor(
    private readonly config: TurnstileConfig,
    private readonly logger: AppLogger,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async verify(token: string | null): Promise<void> {
    if (!token || token.length > MAX_TOKEN_LENGTH) throw new CaptchaFailedError();
    const { status, success, errorCodes } = await this.siteverify(token);
    if (success) return;
    const isServiceError =
      errorCodes.length === 0 || errorCodes.some((code) => SERVICE_ERRORS.has(code));
    if (isServiceError) this.unavailable(status, errorCodes);
    throw new CaptchaFailedError();
  }

  private async siteverify(
    token: string,
  ): Promise<{ status: number; success: boolean; errorCodes: string[] }> {
    try {
      const response = await this.fetchFn(SITEVERIFY_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret: this.config.secretKey, response: token }),
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
      const body: unknown = await response.json();
      return { status: response.status, ...parseResult(body) };
    } catch {
      return this.unavailable(null, []);
    }
  }

  private unavailable(status: number | null, errorCodes: string[]): never {
    this.logger.error(
      { type: "system", event: "captcha.unavailable", status, errorCodes },
      "captcha verification unavailable",
    );
    throw new CaptchaUnavailableError();
  }
}

function parseResult(body: unknown): { success: boolean; errorCodes: string[] } {
  if (typeof body !== "object" || body === null) return { success: false, errorCodes: [] };
  const codes =
    "error-codes" in body && Array.isArray(body["error-codes"]) ? body["error-codes"] : [];
  return {
    success: "success" in body && body.success === true,
    errorCodes: codes.filter((code): code is string => typeof code === "string"),
  };
}

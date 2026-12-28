import { CAPTCHA_TOKEN_HEADER, CLIENT_LOG_LIMITS } from "@khena/shared";
import type { Container } from "../../container";
import { RateLimitedError } from "../../domain/shared/errors";
import { clientIp, FixedWindowRateLimiter } from "./rate-limiter";
import { setRequestActor } from "./request-state";

/** Batas per IP untuk form publik: sama dengan `/api/logs` (03), satu bucket per endpoint. */
export function createPublicFormLimiter(): FixedWindowRateLimiter {
  return new FixedWindowRateLimiter({
    limit: CLIENT_LOG_LIMITS.rateLimitPerMinute,
    windowMs: 60_000,
  });
}

/**
 * Pintu masuk endpoint publik yang menulis data: rate limit per IP, lalu actor ditetapkan
 * `guest:<email>` (lowercase) SEBELUM use case dijalankan supaya kolom audit terisi benar.
 */
export async function admitPublicForm(
  c: Container,
  limiter: FixedWindowRateLimiter,
  request: Request,
  server: Parameters<typeof clientIp>[1],
  email: string,
): Promise<void> {
  if (!limiter.consume(clientIp(request, server, c.config.trustProxy))) {
    throw new RateLimitedError();
  }
  await c.captcha.verify(request.headers.get(CAPTCHA_TOKEN_HEADER));
  setRequestActor(request, { kind: "guest", email: email.trim().toLowerCase() });
}

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { CsrfTokens } from "../../application/ports/csrf-token.port";

/**
 * Token CSRF "signed double submit" (OWASP) yang terikat ke id sesi admin.
 * Format token: "<hmac>.<randomHex>"; sessionId TIDAK disimpan di token, sehingga token
 * milik sesi lain tidak lolos verifikasi.
 */
export class HmacCsrfTokens implements CsrfTokens {
  constructor(private readonly secret: string) {}

  issue(sessionId: string): string {
    const randomValue = randomBytes(32).toString("hex");
    return `${this.sign(sessionId, randomValue)}.${randomValue}`;
  }

  verify(token: string, sessionId: string): boolean {
    const separator = token.indexOf(".");
    if (separator < 0) return false;
    const signature = token.slice(0, separator);
    const randomValue = token.slice(separator + 1);
    if (!randomValue) return false;
    return safeEqualHex(signature, this.sign(sessionId, randomValue));
  }

  private sign(sessionId: string, randomValue: string): string {
    // Pesan dibentuk seperti pseudocode OWASP (panjang!nilai) agar tidak ambigu.
    const message = `${sessionId.length}!${sessionId}!${randomValue.length}!${randomValue}`;
    return createHmac("sha256", this.secret).update(message).digest("hex");
  }
}

function safeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

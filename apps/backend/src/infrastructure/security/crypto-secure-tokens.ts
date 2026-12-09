import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { SecureTokens } from "../../application/ports/secure-token.port";

export class CryptoSecureTokens implements SecureTokens {
  generate(): string {
    return randomBytes(32).toString("base64url");
  }

  hash(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  equals(a: string, b: string): boolean {
    const left = Buffer.from(a);
    const right = Buffer.from(b);
    return left.length === right.length && timingSafeEqual(left, right);
  }
}

/** Token acak untuk pelacakan order guest. Hanya hash yang disimpan di DB. */
export interface SecureTokens {
  /** 32 byte acak, base64url. */
  generate(): string;
  /** sha256 hex. */
  hash(token: string): string;
  /** Perbandingan timing-safe. */
  equals(a: string, b: string): boolean;
}

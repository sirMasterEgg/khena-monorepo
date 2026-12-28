import type { CaptchaVerifier } from "../../src/application/ports/captcha-verifier.port";

/** Meloloskan semua request kecuali `error` diisi. Token yang diterima dicatat untuk pemeriksaan. */
export class FakeCaptchaVerifier implements CaptchaVerifier {
  readonly tokens: (string | null)[] = [];
  error: Error | null = null;

  async verify(token: string | null): Promise<void> {
    this.tokens.push(token);
    if (this.error) throw this.error;
  }
}

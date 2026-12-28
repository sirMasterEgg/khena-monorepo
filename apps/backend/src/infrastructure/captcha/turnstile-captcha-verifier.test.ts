import { describe, expect, it } from "bun:test";
import { fakeFetch } from "../../../tests/fakes/fake-fetch";
import { InMemoryLogger } from "../../../tests/fakes/in-memory-logger";
import { CaptchaFailedError, CaptchaUnavailableError } from "../../domain/shared/errors";
import { TurnstileCaptchaVerifier } from "./turnstile-captcha-verifier";

const SECRET = "secret-uji";
const TOKEN = "token-uji";

function setup(response: Response | Error) {
  const { calls, fetchFn } = fakeFetch(response);
  const logger = new InMemoryLogger();
  const config = { secretKey: SECRET, timeoutMs: 1_000 };
  return { calls, logger, verifier: new TurnstileCaptchaVerifier(config, logger, fetchFn) };
}
const rejected = (code: string, status = 200) =>
  Response.json({ success: false, "error-codes": [code] }, { status });

describe("TurnstileCaptchaVerifier", () => {
  it("token sah: satu request ke siteverify, tidak melempar", async () => {
    const { calls, verifier } = setup(Response.json({ success: true, "error-codes": [] }));
    await verifier.verify(TOKEN);
    expect(calls).toHaveLength(1);
  });

  it("token kosong atau lebih dari 2048 karakter ditolak tanpa request", async () => {
    const { calls, verifier } = setup(Response.json({ success: true }));
    for (const token of [null, "", "x".repeat(2049)]) {
      await expect(verifier.verify(token)).rejects.toBeInstanceOf(CaptchaFailedError);
    }
    expect(calls).toHaveLength(0);
  });

  for (const code of ["invalid-input-response", "timeout-or-duplicate"]) {
    it(`${code} → CaptchaFailedError tanpa log error`, async () => {
      const { logger, verifier } = setup(rejected(code));
      await expect(verifier.verify(TOKEN)).rejects.toBeInstanceOf(CaptchaFailedError);
      expect(JSON.stringify(logger)).not.toContain("captcha.unavailable");
    });
  }

  const outages: [string, Response | Error][] = [
    ["secret salah", rejected("invalid-input-secret", 400)],
    ["gangguan Cloudflare", rejected("internal-error")],
    ["respons bukan JSON", new Response("<html>", { status: 502 })],
    ["jaringan putus", new TypeError("fetch failed")],
  ];
  for (const [name, response] of outages) {
    it(`${name} → CaptchaUnavailableError, log tanpa token dan secret`, async () => {
      const { logger, verifier } = setup(response);
      await expect(verifier.verify(TOKEN)).rejects.toBeInstanceOf(CaptchaUnavailableError);
      const logs = JSON.stringify(logger);
      expect(logs).toContain("captcha.unavailable");
      expect(logs).not.toContain(TOKEN);
      expect(logs).not.toContain(SECRET);
    });
  }
});

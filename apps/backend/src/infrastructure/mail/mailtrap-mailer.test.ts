import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { fakeFetch } from "../../../tests/fakes/fake-fetch";
import { MailDeliveryError } from "./mail-delivery-error";
import { MailtrapMailer, type MailtrapMailerConfig } from "./mailtrap-mailer";

const sending: MailtrapMailerConfig = {
  apiToken: "token-mailtrap",
  mode: "sending",
  from: "Khena <no-reply@khena.test>",
  timeoutMs: 10_000,
};
const sandbox: MailtrapMailerConfig = { ...sending, mode: "sandbox", inboxId: "12345" };
const message = {
  to: "budi@example.com",
  subject: "Subjek rahasia",
  text: "buka http://localhost/reset/token-rahasia",
  html: "<p>buka</p>",
};

let timeout: ReturnType<typeof spyOn<typeof AbortSignal, "timeout">> | undefined;

afterEach(() => {
  timeout?.mockRestore();
  timeout = undefined;
});

async function failureOf(
  config: MailtrapMailerConfig,
  response: Response | Error,
): Promise<unknown> {
  const { fetchFn } = fakeFetch(response);
  return new MailtrapMailer(config, fetchFn).send(message).then(
    () => null,
    (error: unknown) => error,
  );
}

const MODES = [
  { config: sending, url: "https://send.api.mailtrap.io/api/send" },
  { config: sandbox, url: "https://sandbox.api.mailtrap.io/api/send/12345" },
];

for (const { config, url } of MODES) {
  describe(`MailtrapMailer mode ${config.mode}`, () => {
    it("POST dengan Bearer, body JSON, dan batas waktu dari config", async () => {
      timeout = spyOn(AbortSignal, "timeout");
      const { calls, fetchFn } = fakeFetch(Response.json({ success: true, message_ids: ["1"] }));

      await new MailtrapMailer(config, fetchFn).send(message);

      expect(calls).toHaveLength(1);
      expect(calls[0]?.url).toBe(url);
      expect(calls[0]?.init.method).toBe("POST");
      expect(calls[0]?.init.headers).toEqual({
        Authorization: "Bearer token-mailtrap",
        "Content-Type": "application/json",
      });
      expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
        from: { email: "no-reply@khena.test", name: "Khena" },
        to: [{ email: "budi@example.com" }],
        subject: message.subject,
        text: message.text,
        html: message.html,
      });
      expect(timeout).toHaveBeenCalledWith(10_000);
    });

    it("melempar MailDeliveryError berstatus untuk respons gagal, tanpa isi email di pesan", async () => {
      for (const status of [401, 422, 500]) {
        const error = await failureOf(
          config,
          Response.json({ errors: [`${message.subject} ${message.to}`] }, { status }),
        );
        expect(error).toBeInstanceOf(MailDeliveryError);
        expect(error).toMatchObject({ provider: "mailtrap", status });
        expect(String(error)).not.toMatch(/rahasia|budi@example\.com|http/);
      }
    });

    it("menganggap respons 2xx tanpa success: true sebagai gagal", async () => {
      expect(await failureOf(config, Response.json({ success: false }))).toMatchObject({
        provider: "mailtrap",
        status: 200,
      });
    });

    it("melempar MailDeliveryError tanpa status saat jaringan putus", async () => {
      const error = await failureOf(config, new Error(message.text));
      expect(error).toBeInstanceOf(MailDeliveryError);
      expect(error).toMatchObject({ provider: "mailtrap", status: undefined });
      expect(String(error)).not.toMatch(/rahasia|http/);
    });

    it("melempar MailDeliveryError tanpa status saat timeout", async () => {
      // Signal yang sudah abort mensimulasikan batas waktu habis tanpa menunggu waktu nyata.
      timeout = spyOn(AbortSignal, "timeout").mockReturnValue(
        AbortSignal.abort(new DOMException("timed out", "TimeoutError")),
      );
      const error = await failureOf(config, Response.json({ success: true }));
      expect(error).toBeInstanceOf(MailDeliveryError);
      expect(error).toMatchObject({ provider: "mailtrap", status: undefined });
    });
  });
}

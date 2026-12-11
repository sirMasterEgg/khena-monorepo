import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { fakeFetch } from "../../../tests/fakes/fake-fetch";
import { MailDeliveryError } from "./mail-delivery-error";
import { ResendMailer } from "./resend-mailer";

const config = { apiKey: "re_rahasia", from: "Khena <no-reply@khena.test>", timeoutMs: 10_000 };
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

async function failureOf(response: Response | Error): Promise<unknown> {
  const { fetchFn } = fakeFetch(response);
  return new ResendMailer(config, fetchFn).send(message).then(
    () => null,
    (error: unknown) => error,
  );
}

describe("ResendMailer", () => {
  it("POST ke /emails dengan Bearer, body JSON, dan batas waktu dari config", async () => {
    timeout = spyOn(AbortSignal, "timeout");
    const { calls, fetchFn } = fakeFetch(Response.json({ id: "email-1" }));

    await new ResendMailer(config, fetchFn).send(message);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("https://api.resend.com/emails");
    expect(calls[0]?.init.method).toBe("POST");
    expect(calls[0]?.init.headers).toEqual({
      Authorization: "Bearer re_rahasia",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      from: "Khena <no-reply@khena.test>",
      to: ["budi@example.com"],
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    expect(timeout).toHaveBeenCalledWith(10_000);
    expect(calls[0]?.init.signal).toBeInstanceOf(AbortSignal);
  });

  it("tidak mengirim field html kalau pesan hanya teks", async () => {
    const { calls, fetchFn } = fakeFetch(Response.json({ id: "email-1" }));
    await new ResendMailer(config, fetchFn).send({ to: "a@x.com", subject: "s", text: "t" });
    expect(JSON.parse(String(calls[0]?.init.body))).not.toHaveProperty("html");
  });

  it("melempar MailDeliveryError berstatus untuk respons gagal, tanpa isi email di pesan", async () => {
    for (const status of [401, 422, 500]) {
      const error = await failureOf(
        Response.json({ message: `${message.subject} ${message.to}` }, { status }),
      );
      expect(error).toBeInstanceOf(MailDeliveryError);
      expect(error).toMatchObject({ provider: "resend", status });
      expect(String(error)).not.toMatch(/rahasia|budi@example\.com|http/);
    }
  });

  it("menganggap respons 2xx tanpa id sebagai gagal", async () => {
    expect(await failureOf(Response.json({}))).toMatchObject({ provider: "resend", status: 200 });
    expect(await failureOf(new Response("bukan json"))).toMatchObject({ status: 200 });
  });

  it("melempar MailDeliveryError tanpa status saat jaringan putus", async () => {
    const error = await failureOf(new Error(`gagal mengirim ${message.text}`));
    expect(error).toBeInstanceOf(MailDeliveryError);
    expect(error).toMatchObject({ provider: "resend", status: undefined });
    expect(String(error)).not.toMatch(/rahasia|http/);
  });

  it("melempar MailDeliveryError tanpa status saat timeout", async () => {
    // Signal yang sudah abort mensimulasikan batas waktu habis tanpa menunggu waktu nyata.
    timeout = spyOn(AbortSignal, "timeout").mockReturnValue(
      AbortSignal.abort(new DOMException("timed out", "TimeoutError")),
    );
    const error = await failureOf(Response.json({ id: "email-1" }));
    expect(error).toBeInstanceOf(MailDeliveryError);
    expect(error).toMatchObject({ provider: "resend", status: undefined });
  });
});

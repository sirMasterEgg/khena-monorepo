import { describe, expect, it } from "bun:test";
import { InMemoryLogger } from "../../../tests/fakes/in-memory-logger";
import { MailDeliveryError } from "../mail/mail-delivery-error";
import { buildResetPasswordEmail, sendResetEmail } from "./reset-password-email";

const url = "http://localhost:5000/api/auth/reset-password/token-rahasia?callbackURL=x&y=1";
const message = buildResetPasswordEmail("budi@example.com", url);

describe("buildResetPasswordEmail", () => {
  it("memuat tautan di teks dan html yang di-escape", () => {
    expect(message.subject).toBe("Reset your Khena password");
    expect(message.text).toBe(`Open this link to set a new password (valid for one hour): ${url}`);
    expect(message.html).toContain(`<a href="${url.replace("&", "&amp;")}">`);
  });
});

describe("sendResetEmail", () => {
  it("meneruskan pesan ke mailer tanpa menulis log", async () => {
    const sent: unknown[] = [];
    const logger = new InMemoryLogger();
    await sendResetEmail(
      {
        mailer: {
          send: async (mail) => {
            sent.push(mail);
          },
        },
        logger,
      },
      message,
    );
    expect(sent).toEqual([message]);
    expect(logger.logged).toEqual([]);
  });

  it("tidak melempar saat gagal, dan lognya tanpa alamat, subjek, atau tautan", async () => {
    for (const [error, provider, status] of [
      [new MailDeliveryError("resend", 401), "resend", 401],
      [new Error(`${message.to} ${url}`), undefined, undefined],
    ] as const) {
      const logger = new InMemoryLogger();
      await sendResetEmail({ mailer: { send: () => Promise.reject(error) }, logger }, message);
      expect(logger.logged).toEqual([
        {
          level: "error",
          fields: { type: "system", event: "mail.send_failed", provider, status },
          message: "reset password email failed",
        },
      ]);
      expect(JSON.stringify(logger.logged)).not.toMatch(/budi@|token-rahasia|Reset your/);
    }
  });
});

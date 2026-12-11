import type { Mailer, MailMessage } from "../../application/ports/mailer.port";
import { MailDeliveryError } from "./mail-delivery-error";
import { postMail } from "./post-mail";

const RESEND_URL = "https://api.resend.com/emails";

/** Resend HTTP API, penyedia utama (K44). `fetchFn` bisa diganti di test. */
export class ResendMailer implements Mailer {
  constructor(
    private readonly config: { apiKey: string; from: string; timeoutMs: number },
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async send(message: MailMessage): Promise<void> {
    const { status, data } = await postMail({
      provider: "resend",
      url: RESEND_URL,
      token: this.config.apiKey,
      body: {
        from: this.config.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      },
      timeoutMs: this.config.timeoutMs,
      fetchFn: this.fetchFn,
    });
    const accepted =
      typeof data === "object" && data !== null && "id" in data && typeof data.id === "string";
    if (!accepted) throw new MailDeliveryError("resend", status);
  }
}

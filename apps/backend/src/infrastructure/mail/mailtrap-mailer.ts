import type { Mailer, MailMessage } from "../../application/ports/mailer.port";
import { MailDeliveryError } from "./mail-delivery-error";
import { type Mailbox, parseMailbox } from "./mailbox";
import { postMail } from "./post-mail";

const SENDING_URL = "https://send.api.mailtrap.io/api/send";
const SANDBOX_URL = "https://sandbox.api.mailtrap.io/api/send";

export interface MailtrapMailerConfig {
  apiToken: string;
  /** `sandbox`: email ditangkap inbox Email Testing, tidak sampai ke penerima. */
  mode: "sending" | "sandbox";
  /** Wajib untuk mode sandbox (dijaga config). */
  inboxId?: string;
  from: string;
  timeoutMs: number;
}

/** Mailtrap API, alternatif Resend (K44). `fetchFn` bisa diganti di test. */
export class MailtrapMailer implements Mailer {
  private readonly url: string;
  private readonly sender: Mailbox;

  constructor(
    private readonly config: MailtrapMailerConfig,
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    this.url =
      config.mode === "sandbox"
        ? `${SANDBOX_URL}/${encodeURIComponent(config.inboxId ?? "")}`
        : SENDING_URL;
    this.sender = parseMailbox(config.from);
  }

  async send(message: MailMessage): Promise<void> {
    const { status, data } = await postMail({
      provider: "mailtrap",
      url: this.url,
      token: this.config.apiToken,
      body: {
        from: this.sender,
        to: [{ email: message.to }],
        subject: message.subject,
        text: message.text,
        html: message.html,
      },
      timeoutMs: this.config.timeoutMs,
      fetchFn: this.fetchFn,
    });
    const accepted =
      typeof data === "object" && data !== null && "success" in data && data.success === true;
    if (!accepted) throw new MailDeliveryError("mailtrap", status);
  }
}

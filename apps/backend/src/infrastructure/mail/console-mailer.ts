import type { Mailer, MailMessage } from "../../application/ports/mailer.port";

const SEPARATOR = "-".repeat(72);

/**
 * Mailer development: mencetak email ke stdout supaya tautan di dalamnya bisa langsung dipakai.
 *
 * K45: ini satu-satunya kode backend yang boleh memakai `console` (pengecualian 00 §7.3), dan
 * hanya saat NODE_ENV=development (dijaga config). Sengaja bukan lewat logger supaya isi email,
 * termasuk tautan reset, tidak masuk file log.
 */
export class ConsoleMailer implements Mailer {
  constructor(private readonly from: string) {}

  async send(message: MailMessage): Promise<void> {
    console.info(
      [
        SEPARATOR,
        `From: ${this.from}`,
        `To: ${message.to}`,
        `Subject: ${message.subject}`,
        "",
        message.text,
        SEPARATOR,
      ].join("\n"),
    );
  }
}

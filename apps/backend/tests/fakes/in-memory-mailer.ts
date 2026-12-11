import type { Mailer, MailMessage } from "../../src/application/ports/mailer.port";

export class InMemoryMailer implements Mailer {
  readonly sent: MailMessage[] = [];
  /** Isi untuk mensimulasikan penyedia email gagal. */
  failWith: Error | null = null;

  async send(message: MailMessage): Promise<void> {
    if (this.failWith) throw this.failWith;
    this.sent.push(message);
  }
}

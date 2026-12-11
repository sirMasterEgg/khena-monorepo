import type { Mailer } from "../../application/ports/mailer.port";
import type { AppConfig } from "../config/env";
import { ConsoleMailer } from "./console-mailer";
import { MailtrapMailer } from "./mailtrap-mailer";
import { OutboxFileMailer } from "./outbox-file-mailer";
import { ResendMailer } from "./resend-mailer";

/**
 * Memilih satu adapter dari `MAILER_DRIVER` (K44: tanpa failover otomatis). Pembatasan driver per
 * NODE_ENV dan kelengkapan kunci sudah diperiksa saat config dibaca.
 */
export function createMailer(
  config: Pick<AppConfig, "mail">,
  deps: { nextId: () => string; now: () => Date; fetchFn?: typeof fetch },
): Mailer {
  const { driver, from, outboxDir, resend, mailtrap, timeoutMs } = config.mail;
  switch (driver) {
    case "console":
      return new ConsoleMailer(from);
    case "outbox":
      return new OutboxFileMailer({ dir: outboxDir, from, nextId: deps.nextId, now: deps.now });
    case "resend":
      if (!resend) throw new Error("Missing resend mail config");
      return new ResendMailer({ apiKey: resend.apiKey, from, timeoutMs }, deps.fetchFn);
    case "mailtrap":
      if (!mailtrap) throw new Error("Missing mailtrap mail config");
      return new MailtrapMailer({ ...mailtrap, from, timeoutMs }, deps.fetchFn);
  }
}

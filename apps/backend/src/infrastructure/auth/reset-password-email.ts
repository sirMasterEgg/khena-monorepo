import type { AppLogger } from "../../application/ports/logger.port";
import type { Mailer, MailMessage } from "../../application/ports/mailer.port";
import { MailDeliveryError } from "../mail/mail-delivery-error";

/** Tautan datang dari better-auth, tapi tetap di-escape karena masuk ke atribut HTML. */
function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
}

export function buildResetPasswordEmail(to: string, url: string): MailMessage {
  const intro = "Open this link to set a new password (valid for one hour):";
  const href = escapeHtml(url);
  return {
    to,
    subject: "Reset your Khena password",
    text: `${intro} ${url}`,
    html: `<p>${intro}</p><p><a href="${href}">${href}</a></p>`,
  };
}

/**
 * Tidak pernah melempar, supaya pemanggil bisa melepasnya tanpa `await`: kegagalan hanya dicatat.
 * JANGAN mencatat alamat, subjek, atau tautan (00 §7.3), termasuk lewat pesan error aslinya.
 */
export async function sendResetEmail(
  deps: { mailer: Mailer; logger: AppLogger },
  message: MailMessage,
): Promise<void> {
  try {
    await deps.mailer.send(message);
  } catch (error) {
    const delivery = error instanceof MailDeliveryError ? error : undefined;
    deps.logger.error(
      {
        type: "system",
        event: "mail.send_failed",
        provider: delivery?.provider,
        status: delivery?.status,
      },
      "reset password email failed",
    );
  }
}

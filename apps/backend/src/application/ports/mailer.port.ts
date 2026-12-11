/** Isi satu email keluar. `html` opsional; `text` selalu ada supaya email terbaca di klien apa pun. */
export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * Pengirim email. Adapter di `infrastructure/mail` (console, outbox, resend, mailtrap) dipilih lewat
 * `MAILER_DRIVER`; pemakai port tidak tahu penyedia yang aktif. `send` melempar kalau gagal.
 */
export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

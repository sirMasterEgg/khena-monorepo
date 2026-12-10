/** Isi satu email keluar. `html` opsional; `text` selalu ada supaya email terbaca di klien apa pun. */
export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * Pengirim email. Adapter saat ini hanya `outbox` (menulis file, tanpa SMTP); layanan email asli
 * ditambahkan sebagai adapter baru tanpa mengubah pemakai port ini.
 */
export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

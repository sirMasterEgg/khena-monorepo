export type MailProvider = "resend" | "mailtrap";

/**
 * Pengiriman ke penyedia email gagal. Pesannya sengaja hanya memuat nama penyedia dan status:
 * isi email (subjek, alamat, tautan reset) tidak boleh ikut masuk log lewat error (00 §7.3).
 */
export class MailDeliveryError extends Error {
  constructor(
    readonly provider: MailProvider,
    /** Status HTTP penyedia; kosong kalau tidak ada respons (timeout / jaringan). */
    readonly status?: number,
  ) {
    super(
      status === undefined
        ? `${provider} mail delivery failed`
        : `${provider} mail delivery failed with status ${status}`,
    );
    this.name = "MailDeliveryError";
  }
}

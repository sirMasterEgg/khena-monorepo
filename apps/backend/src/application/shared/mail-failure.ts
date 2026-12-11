/**
 * Field log untuk kegagalan kirim email. Dibaca secara struktural karena application tidak boleh
 * mengimpor MailDeliveryError dari infrastructure (00 §3.1). `message` sengaja tidak disertakan:
 * isinya bisa memuat alamat atau tautan dari penyedia (00 §7.3).
 */
export function mailFailureFields(error: unknown): {
  errorName: string;
  provider?: string;
  status?: number;
} {
  const fields: { errorName: string; provider?: string; status?: number } = {
    errorName: error instanceof Error ? error.name : "unknown",
  };
  if (typeof error !== "object" || error === null) return fields;
  if ("provider" in error && typeof error.provider === "string") fields.provider = error.provider;
  if ("status" in error && typeof error.status === "number") fields.status = error.status;
  return fields;
}

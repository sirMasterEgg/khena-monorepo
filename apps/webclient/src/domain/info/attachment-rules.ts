/** Aturan lampiran lamaran kerja, cerminan validasi backend supaya pengguna tahu sebelum mengirim. */
export const MAX_CAREER_ATTACHMENT_BYTES = 5 * 1024 * 1024;

export const ALLOWED_CAREER_ATTACHMENT_EXTENSIONS = [
  ".pdf",
  ".doc",
  ".docx",
  ".jpg",
  ".jpeg",
  ".png",
] as const;

/** Batas lampiran form kontak di backend. */
export const MAX_INQUIRY_ATTACHMENT_BYTES = 5 * 1024 * 1024;

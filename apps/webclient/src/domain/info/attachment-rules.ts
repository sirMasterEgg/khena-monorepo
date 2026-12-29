import { detectFileSignature } from "@khena/shared";

/** Aturan lampiran lamaran kerja, cerminan validasi backend supaya pengguna tahu sebelum mengirim. */
export const MAX_CAREER_ATTACHMENT_BYTES = 5 * 1024 * 1024;

/** Sama dengan backend: CV hanya dokumen, tanpa gambar. */
export const ALLOWED_CAREER_ATTACHMENT_EXTENSIONS = [".pdf", ".doc", ".docx"] as const;

/** Batas lampiran form kontak di backend. */
export const MAX_INQUIRY_ATTACHMENT_BYTES = 5 * 1024 * 1024;

/**
 * Memeriksa isi file dari magic byte (K73), bukan dari nama. DOC dan DOCX berbagi wadah dengan format lain
 * (OLE2 dan ZIP), jadi ekstensinya ikut diperiksa; isi pastinya diperiksa backend.
 */
export function isDocumentFile(head: Uint8Array, fileName: string): boolean {
  const name = fileName.toLowerCase();
  switch (detectFileSignature(head)) {
    case "application/pdf":
      return true;
    case "application/x-cfb":
      return name.endsWith(".doc");
    case "application/zip":
      return name.endsWith(".docx");
    default:
      return false;
  }
}

/** Lampiran pesan kontak: dokumen, JPEG, atau PNG. */
export function isInquiryFile(head: Uint8Array, fileName: string): boolean {
  const mime = detectFileSignature(head);
  return mime === "image/jpeg" || mime === "image/png" || isDocumentFile(head, fileName);
}

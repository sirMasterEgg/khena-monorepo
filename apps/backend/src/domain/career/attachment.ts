import { PayloadTooLargeError, UnsupportedMediaTypeError } from "../shared/errors";

/** Batas ukuran file privat pengunjung (CV, lampiran pesan): sama dengan backend lama. */
export const PRIVATE_ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;

const PDF = "application/pdf";
const DOC = "application/msword";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const JPEG = "image/jpeg";
const PNG = "image/png";

/** CV pelamar: PDF, DOC, DOCX. */
export const CV_MIME_TYPES: readonly string[] = [PDF, DOC, DOCX];
/** Lampiran pesan kontak: dokumen yang sama ditambah gambar jpeg/png. */
export const MESSAGE_ATTACHMENT_MIME_TYPES: readonly string[] = [PDF, DOC, DOCX, JPEG, PNG];

export interface PrivateFile {
  name: string;
  bytes: Uint8Array;
}

export interface ResolvedFileType {
  mime: string;
  ext: string;
}

/**
 * Menentukan tipe file dari hasil deteksi isi (BUKAN dari klaim client) dan memeriksa ukuran.
 * ".doc" lama terdeteksi sebagai container OLE2 ("application/x-cfb"): diterima sebagai Word
 * hanya bila nama file berakhiran ".doc", supaya OLE2 lain tidak ikut lolos.
 */
export function resolvePrivateFileType(
  file: PrivateFile,
  detected: ResolvedFileType | null,
  allowed: readonly string[],
): ResolvedFileType {
  if (file.bytes.byteLength > PRIVATE_ATTACHMENT_MAX_BYTES) {
    throw new PayloadTooLargeError("file too large");
  }
  const legacyDoc =
    detected?.mime === "application/x-cfb" && file.name.toLowerCase().endsWith(".doc");
  const resolved = legacyDoc ? { mime: DOC, ext: "doc" } : detected;
  if (!resolved || !allowed.includes(resolved.mime)) {
    throw new UnsupportedMediaTypeError("unsupported file type");
  }
  return resolved;
}

/** Nama asli file untuk disimpan/diunduh: tanpa path dan karakter kontrol, maksimal 255. */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const cleaned = Array.from(base)
    .filter((char) => char.charCodeAt(0) > 31 && char.charCodeAt(0) !== 127)
    .join("")
    .trim();
  return (cleaned || "file").slice(0, 255);
}

export function attachmentObjectKey(
  folder: "applicants" | "inquiries",
  id: string,
  ext: string,
): string {
  return `attachments/${folder}/${id}.${ext}`;
}

export interface Attachment {
  id: string;
  objectKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

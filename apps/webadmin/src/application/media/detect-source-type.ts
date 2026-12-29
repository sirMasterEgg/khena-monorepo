import { detectFileSignature, FILE_SIGNATURE_BYTES } from "@khena/shared";
import type { UploadSource } from "../ports/media-repository.port";
import { AppError } from "../shared/app-error";

export const MEDIA_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "application/pdf",
  "video/mp4",
] as const;

/**
 * Tipe dari magic byte (K73), bukan dari ekstensi yang dipakai browser untuk `File.type`. Melempar error
 * yang sama dengan backend supaya pesannya sama.
 */
export async function detectSourceType(
  source: UploadSource,
  allowed: readonly string[],
): Promise<string> {
  const head = await source.slice(0, Math.min(FILE_SIGNATURE_BYTES, source.size));
  const mime = detectFileSignature(head);
  if (!mime || !allowed.includes(mime)) {
    throw new AppError(415, "UNSUPPORTED_MEDIA_TYPE", "unsupported file type");
  }
  return mime;
}

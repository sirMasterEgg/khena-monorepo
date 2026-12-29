import type { MediaFileDto } from "@khena/shared";
import type { MediaRepository, UploadSource } from "../ports/media-repository.port";
import { detectSourceType, MEDIA_MIME_TYPES } from "./detect-source-type";
import { sendParts } from "./send-parts";

/** Batas upload langsung di backend (MEDIA_MAX_DIRECT_UPLOAD_BYTES default). Di atas ini pakai multipart. */
export const DIRECT_UPLOAD_MAX_BYTES = 10 * 1024 * 1024;

/**
 * Upload satu file: langsung kalau kecil, multipart per `partSize` (dari respons init) kalau besar.
 * Part dikirim berurutan; kalau ada yang gagal upload dibatalkan supaya baris `pending` tidak menggantung.
 * `onProgress` menerima 0–100.
 */
export async function uploadMediaFile(
  repo: MediaRepository,
  picked: UploadSource,
  path: string,
  onProgress?: (percent: number) => void,
): Promise<MediaFileDto> {
  const source: UploadSource = {
    name: picked.name,
    size: picked.size,
    type: await detectSourceType(picked, MEDIA_MIME_TYPES),
    slice: (start, end) => picked.slice(start, end),
  };
  if (source.size <= DIRECT_UPLOAD_MAX_BYTES) {
    const file = await repo.uploadDirect(source, path);
    onProgress?.(100);
    return file;
  }

  const init = await repo.multipartInit(source, path);
  try {
    const parts = await sendParts(
      source,
      init.partSize,
      (partNumber, bytes) => repo.multipartPart(init.mediaId, partNumber, bytes),
      onProgress,
    );
    return await repo.multipartComplete(init.mediaId, parts);
  } catch (error) {
    // Pembatalan best-effort: error asli yang dilempar ke pemanggil.
    await repo.multipartAbort(init.mediaId).catch(() => undefined);
    throw error;
  }
}

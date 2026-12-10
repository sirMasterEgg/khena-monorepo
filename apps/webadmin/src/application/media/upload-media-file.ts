import type { MediaFileDto, MultipartPartDto } from "@khena/shared";
import type { MediaRepository, UploadSource } from "../ports/media-repository.port";

/** Batas upload langsung di backend (MEDIA_MAX_DIRECT_UPLOAD_BYTES default). Di atas ini pakai multipart. */
export const DIRECT_UPLOAD_MAX_BYTES = 10 * 1024 * 1024;

/**
 * Upload satu file: langsung kalau kecil, multipart per `partSize` (dari respons init) kalau besar.
 * Part dikirim berurutan; kalau ada yang gagal upload dibatalkan supaya baris `pending` tidak menggantung.
 * `onProgress` menerima 0–100.
 */
export async function uploadMediaFile(
  repo: MediaRepository,
  source: UploadSource,
  path: string,
  onProgress?: (percent: number) => void,
): Promise<MediaFileDto> {
  if (source.size <= DIRECT_UPLOAD_MAX_BYTES) {
    const file = await repo.uploadDirect(source, path);
    onProgress?.(100);
    return file;
  }

  const init = await repo.multipartInit(source, path);
  const parts: MultipartPartDto[] = [];
  try {
    const totalParts = Math.ceil(source.size / init.partSize);
    for (let index = 0; index < totalParts; index++) {
      const start = index * init.partSize;
      const bytes = await source.slice(start, Math.min(start + init.partSize, source.size));
      parts.push(await repo.multipartPart(init.mediaId, index + 1, bytes));
      onProgress?.(Math.round(((index + 1) / totalParts) * 100));
    }
    return await repo.multipartComplete(init.mediaId, parts);
  } catch (error) {
    // Pembatalan best-effort: error asli yang dilempar ke pemanggil.
    await repo.multipartAbort(init.mediaId).catch(() => undefined);
    throw error;
  }
}

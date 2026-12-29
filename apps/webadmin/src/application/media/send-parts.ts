import type { MultipartPartDto } from "@khena/shared";
import type { UploadSource } from "../ports/media-repository.port";

/** Mengirim file per `partSize`, berurutan. `onProgress` menerima 0–100. */
export async function sendParts(
  source: UploadSource,
  partSize: number,
  send: (partNumber: number, bytes: Uint8Array<ArrayBuffer>) => Promise<MultipartPartDto>,
  onProgress?: (percent: number) => void,
): Promise<MultipartPartDto[]> {
  const parts: MultipartPartDto[] = [];
  const total = Math.ceil(source.size / partSize);
  for (let index = 0; index < total; index++) {
    const start = index * partSize;
    const bytes = await source.slice(start, Math.min(start + partSize, source.size));
    parts.push(await send(index + 1, bytes));
    onProgress?.(Math.round(((index + 1) / total) * 100));
  }
  return parts;
}

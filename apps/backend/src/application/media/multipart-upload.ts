import { MULTIPART_PART_SIZE } from "../../domain/media/media";
import {
  BusinessRuleError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
} from "../../domain/shared/errors";
import type { FileStorage } from "../ports/file-storage.port";
import type { FileTypeDetector } from "../ports/file-type-detector.port";

export interface MultipartDeps {
  storage: FileStorage;
  detector: FileTypeDetector;
}

/** Upload bertahap yang sedang berjalan (media library atau Pages). */
export interface MultipartTarget {
  objectKey: string;
  uploadId: string;
  mimeType: string;
  /** Ukuran yang diumumkan saat init. */
  sizeBytes: number;
}

/**
 * Mengunggah satu part. Part pertama memuat magic byte, jadi file palsu ditolak di sini, bukan setelah
 * ratusan MB terkirim. Tipe harus SAMA dengan yang diumumkan: Content-Type objek sudah dikunci saat init.
 */
export async function putPart(
  deps: MultipartDeps,
  target: MultipartTarget,
  partNumber: number,
  bytes: Uint8Array,
): Promise<{ partNumber: number; etag: string }> {
  if (bytes.byteLength > MULTIPART_PART_SIZE) throw new PayloadTooLargeError("file too large");
  if (partNumber > Math.ceil(target.sizeBytes / MULTIPART_PART_SIZE)) {
    throw new BusinessRuleError("invalid part number");
  }
  if (partNumber === 1 && (await deps.detector.detect(bytes))?.mime !== target.mimeType) {
    throw new UnsupportedMediaTypeError("unsupported file type");
  }
  const { etag } = await deps.storage.uploadPart(
    target.objectKey,
    target.uploadId,
    partNumber,
    bytes,
  );
  return { partNumber, etag };
}

/**
 * Menggabungkan part lalu memeriksa hasilnya: client bisa melewatkan part 1 atau salah mengumumkan
 * ukuran. Objek yang tidak sah dihapus. Mengembalikan ukuran sebenarnya.
 */
export async function finishMultipart(
  deps: MultipartDeps,
  target: MultipartTarget,
  parts: { partNumber: number; etag: string }[],
  maxBytes: number,
): Promise<{ sizeBytes: number }> {
  if (parts.length === 0) throw new BusinessRuleError("no parts uploaded");
  await deps.storage.completeMultipart(target.objectKey, target.uploadId, parts);
  const { sizeBytes, head } = await readHead(deps.storage, target.objectKey);
  if (sizeBytes > maxBytes) {
    await deps.storage.delete(target.objectKey);
    throw new PayloadTooLargeError("file too large");
  }
  if ((await deps.detector.detect(head))?.mime !== target.mimeType) {
    await deps.storage.delete(target.objectKey);
    throw new UnsupportedMediaTypeError("unsupported file type");
  }
  return { sizeBytes };
}

/** Ukuran dan awal objek (cukup untuk magic byte) tanpa mengunduh semuanya. */
async function readHead(storage: FileStorage, key: string, bytes = 4100) {
  const { body, sizeBytes } = await storage.get(key);
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < bytes) {
    const { value, done } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    total += value.byteLength;
  }
  await reader.cancel();
  const head = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    head.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { sizeBytes, head };
}

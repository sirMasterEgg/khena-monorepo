import {
  type Attachment,
  attachmentObjectKey,
  type PrivateFile,
  resolvePrivateFileType,
  safeFileName,
} from "../../domain/career/attachment";
import type { NewAttachment } from "../../domain/career/career.repository";
import { BusinessRuleError, NotFoundError } from "../../domain/shared/errors";
import type { StoredObject } from "../ports/file-storage.port";
import type { FileTypeDetector } from "../ports/file-type-detector.port";
import type { IdGenerator } from "../ports/id-generator.port";
import type { AppLogger } from "../ports/logger.port";
import type { PrivateFileStorage } from "../ports/private-file-storage.port";

export interface PrivateAttachmentDeps {
  storage: PrivateFileStorage;
  detector: FileTypeDetector;
  ids: IdGenerator;
  logger: AppLogger;
}

/**
 * Memeriksa file privat (ukuran, tipe dari isi) lalu mengunggahnya. Mengembalikan data baris
 * `attachments` yang SIAP disimpan; pemanggil menyimpannya di transaksi yang sama dengan baris
 * induk dan memanggil `discardObject` bila penyimpanan gagal. Tidak pernah membuat URL publik.
 */
export async function uploadPrivateFile(
  deps: PrivateAttachmentDeps,
  file: PrivateFile,
  folder: "applicants" | "inquiries",
  allowedMimeTypes: readonly string[],
): Promise<NewAttachment> {
  if (file.bytes.byteLength === 0) throw new BusinessRuleError("file is empty");
  const detected = await deps.detector.detect(file.bytes);
  const type = resolvePrivateFileType(file, detected, allowedMimeTypes);
  const id = deps.ids.next();
  const objectKey = attachmentObjectKey(folder, id, type.ext);
  await deps.storage.put(objectKey, file.bytes, type.mime);
  return {
    id,
    objectKey,
    originalName: safeFileName(file.name),
    mimeType: type.mime,
    sizeBytes: file.bytes.byteLength,
  };
}

/** Best effort: objek yang tidak jadi dirujuk (atau datanya sudah dihapus) tidak boleh yatim. */
export async function discardObject(
  deps: Pick<PrivateAttachmentDeps, "storage" | "logger">,
  objectKey: string,
): Promise<void> {
  try {
    await deps.storage.delete(objectKey);
  } catch (error) {
    deps.logger.warn(
      { type: "storage", objectKey, error },
      "failed to delete private attachment object; orphan object left in storage",
    );
  }
}

/** Membuka file privat untuk diunduh admin. */
export async function openAttachment(
  storage: PrivateFileStorage,
  attachment: Attachment,
): Promise<{ attachment: Attachment; object: StoredObject }> {
  try {
    return { attachment, object: await storage.get(attachment.objectKey) };
  } catch {
    // Baris ada tapi objeknya hilang dari storage: bagi client sama dengan file tidak ada.
    throw new NotFoundError("file not found");
  }
}

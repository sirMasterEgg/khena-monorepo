import type { MultipartInitDto } from "@khena/shared";
import type { FolderRepository } from "../../domain/media/folder.repository";
import {
  buildObjectKey,
  deriveMediaType,
  extensionOf,
  isAllowedMediaMime,
  type MediaFile,
  MULTIPART_PART_SIZE,
  sanitizeFileName,
} from "../../domain/media/media";
import type { MediaRepository } from "../../domain/media/media.repository";
import {
  BusinessRuleError,
  NotFoundError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
} from "../../domain/shared/errors";
import type { Clock } from "../ports/clock.port";
import type { FileStorage } from "../ports/file-storage.port";
import type { FileTypeDetector } from "../ports/file-type-detector.port";
import type { IdGenerator } from "../ports/id-generator.port";
import type { AppLogger } from "../ports/logger.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { resolveFolder } from "./folder-use-cases";

/** Klaim client (image/jpg vs image/jpeg) hanya dibandingkan kategorinya dengan hasil deteksi. */
function assertSameCategory(claimed: string, detected: string): void {
  if (claimed.split("/")[0] !== detected.split("/")[0]) {
    throw new UnsupportedMediaTypeError("unsupported file type");
  }
}

function normalizeAlt(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

interface UploadDeps {
  folders: FolderRepository;
  media: MediaRepository;
  storage: FileStorage;
  detector: FileTypeDetector;
  ids: IdGenerator;
  clock: Clock;
  logger: AppLogger;
  limits: { maxDirectUploadBytes: number; maxMultipartUploadBytes: number };
}

export interface UploadDirectInput {
  bytes: Uint8Array;
  originalName: string;
  claimedMime: string;
  path: string;
  altText?: string | null;
}

export class UploadDirectUseCase implements UseCase<UploadDirectInput, MediaFile> {
  readonly name = "media.file.upload_direct";

  constructor(private readonly deps: UploadDeps) {}

  async execute(input: UploadDirectInput, ctx: ActionContext): Promise<MediaFile> {
    if (input.bytes.byteLength > this.deps.limits.maxDirectUploadBytes) {
      throw new PayloadTooLargeError("file too large");
    }
    const folder = await resolveFolder(this.deps.folders, input.path);
    const detected = await this.deps.detector.detect(input.bytes);
    if (!detected || !isAllowedMediaMime(detected.mime)) {
      throw new UnsupportedMediaTypeError("unsupported file type");
    }
    assertSameCategory(input.claimedMime, detected.mime);

    const id = this.deps.ids.next();
    const key = buildObjectKey(id, detected.ext, this.deps.clock.now());
    await this.deps.storage.put(key, input.bytes, detected.mime);
    try {
      const fileName = sanitizeFileName(input.originalName);
      return await this.deps.media.create(
        {
          id,
          folderId: folder?.id ?? null,
          name: fileName,
          originalName: fileName,
          type: deriveMediaType(detected.mime),
          mimeType: detected.mime,
          extension: detected.ext,
          sizeBytes: input.bytes.byteLength,
          objectKey: key,
          width: null,
          height: null,
          altText: normalizeAlt(input.altText),
          status: "ready",
          uploadId: null,
        },
        ctx.actor,
      );
    } catch (error) {
      try {
        await this.deps.storage.delete(key);
      } catch (cleanupError) {
        this.deps.logger.warn(
          { type: "cleanup", requestId: ctx.requestId, key, err: cleanupError },
          "failed to delete uploaded object after rollback",
        );
      }
      throw error;
    }
  }
}

export interface MultipartInitInput {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  path: string;
}

export class MultipartInitUseCase implements UseCase<MultipartInitInput, MultipartInitDto> {
  readonly name = "media.file.multipart_init";

  constructor(private readonly deps: UploadDeps) {}

  async execute(input: MultipartInitInput, ctx: ActionContext): Promise<MultipartInitDto> {
    if (!isAllowedMediaMime(input.mimeType))
      throw new UnsupportedMediaTypeError("unsupported file type");
    if (input.sizeBytes > this.deps.limits.maxMultipartUploadBytes) {
      throw new PayloadTooLargeError("file too large");
    }
    const folder = await resolveFolder(this.deps.folders, input.path);
    const id = this.deps.ids.next();
    const extension = extensionOf(input.fileName);
    const key = buildObjectKey(id, extension, this.deps.clock.now());
    const { uploadId } = await this.deps.storage.createMultipart(key, input.mimeType);
    const fileName = sanitizeFileName(input.fileName);
    await this.deps.media.create(
      {
        id,
        folderId: folder?.id ?? null,
        name: fileName,
        originalName: fileName,
        type: deriveMediaType(input.mimeType),
        mimeType: input.mimeType,
        extension,
        sizeBytes: input.sizeBytes,
        objectKey: key,
        width: null,
        height: null,
        altText: null,
        status: "pending",
        uploadId,
      },
      ctx.actor,
    );
    return { mediaId: id, uploadId, partSize: MULTIPART_PART_SIZE };
  }
}

async function loadPending(
  media: MediaRepository,
  mediaId: string,
): Promise<MediaFile & { uploadId: string }> {
  const file = await media.findById(mediaId);
  if (!file || file.status !== "pending" || !file.uploadId) {
    throw new NotFoundError("upload not found");
  }
  return file as MediaFile & { uploadId: string };
}

export interface MultipartPartInput {
  mediaId: string;
  partNumber: number;
  bytes: Uint8Array;
}

export class MultipartPartUseCase
  implements UseCase<MultipartPartInput, { partNumber: number; etag: string }>
{
  readonly name = "media.file.multipart_part";

  constructor(private readonly deps: { media: MediaRepository; storage: FileStorage }) {}

  async execute(input: MultipartPartInput) {
    const file = await loadPending(this.deps.media, input.mediaId);
    if (input.bytes.byteLength > MULTIPART_PART_SIZE)
      throw new PayloadTooLargeError("file too large");
    const { etag } = await this.deps.storage.uploadPart(
      file.objectKey,
      file.uploadId,
      input.partNumber,
      input.bytes,
    );
    return { partNumber: input.partNumber, etag };
  }
}

export interface MultipartCompleteInput {
  mediaId: string;
  parts: { partNumber: number; etag: string }[];
}

/** Ambil awal objek (cukup untuk magic bytes) dari storage. */
async function readHead(storage: FileStorage, key: string, bytes = 4100): Promise<Uint8Array> {
  const { body } = await storage.get(key);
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
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

export class MultipartCompleteUseCase implements UseCase<MultipartCompleteInput, MediaFile> {
  readonly name = "media.file.multipart_complete";

  constructor(
    private readonly deps: {
      media: MediaRepository;
      storage: FileStorage;
      detector: FileTypeDetector;
      limits: { maxMultipartUploadBytes: number };
    },
  ) {}

  async execute(input: MultipartCompleteInput, ctx: ActionContext): Promise<MediaFile> {
    const file = await loadPending(this.deps.media, input.mediaId);
    if (input.parts.length === 0) throw new BusinessRuleError("no parts uploaded");
    await this.deps.storage.completeMultipart(file.objectKey, file.uploadId, input.parts);

    const head = await this.deps.storage.head(file.objectKey);
    const detected = await this.deps.detector.detect(
      await readHead(this.deps.storage, file.objectKey),
    );
    const sizeBytes = head?.sizeBytes ?? file.sizeBytes;
    const invalid =
      !detected ||
      !isAllowedMediaMime(detected.mime) ||
      detected.mime.split("/")[0] !== file.mimeType.split("/")[0] ||
      sizeBytes > this.deps.limits.maxMultipartUploadBytes;
    if (invalid) {
      await this.deps.storage.delete(file.objectKey);
      await this.deps.media.softDelete(file.id, ctx.actor);
      if (sizeBytes > this.deps.limits.maxMultipartUploadBytes) {
        throw new PayloadTooLargeError("file too large");
      }
      throw new UnsupportedMediaTypeError("unsupported file type");
    }
    return this.deps.media.update(
      file.id,
      { status: "ready", uploadId: null, sizeBytes, mimeType: detected.mime },
      ctx.actor,
    );
  }
}

export class MultipartAbortUseCase implements UseCase<{ mediaId: string }, { id: string }> {
  readonly name = "media.file.multipart_abort";

  constructor(private readonly deps: { media: MediaRepository; storage: FileStorage }) {}

  async execute(input: { mediaId: string }, ctx: ActionContext) {
    const file = await loadPending(this.deps.media, input.mediaId);
    await this.deps.storage.abortMultipart(file.objectKey, file.uploadId);
    await this.deps.media.softDelete(file.id, ctx.actor);
    return { id: file.id };
  }
}

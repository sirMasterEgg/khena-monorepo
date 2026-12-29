import { allowsChunkedUpload, assertKnownPageSection, pageObjectKey } from "../../domain/cms/page";
import type { PageUploadFile } from "../../domain/cms/page-upload";
import type { PageUploadRepository } from "../../domain/cms/page-upload.repository";
import { extensionForMime, MULTIPART_PART_SIZE } from "../../domain/media/media";
import {
  NotFoundError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
} from "../../domain/shared/errors";
import { finishMultipart, type MultipartDeps, putPart } from "../media/multipart-upload";
import type { IdGenerator } from "../ports/id-generator.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

interface Deps extends MultipartDeps {
  uploads: PageUploadRepository;
  ids: IdGenerator;
  limits: { maxMultipartUploadBytes: number };
}

async function loadUpload(
  uploads: PageUploadRepository,
  id: string,
  status?: PageUploadFile["status"],
): Promise<PageUploadFile> {
  const upload = await uploads.findById(id);
  if (!upload || (status && upload.status !== status)) throw new NotFoundError("upload not found");
  return upload;
}

export interface PageUploadInitInput {
  page: string;
  section: string;
  mimeType: string;
  sizeBytes: number;
}

export class InitPageUploadUseCase
  implements UseCase<PageUploadInitInput, { uploadId: string; partSize: number }>
{
  readonly name = "cms.page_upload.init";
  constructor(private readonly deps: Deps) {}

  async execute(input: PageUploadInitInput, ctx: ActionContext) {
    assertKnownPageSection(input.page, input.section);
    if (!allowsChunkedUpload(input.page, input.section, input.mimeType)) {
      throw new UnsupportedMediaTypeError("unsupported file type");
    }
    if (input.sizeBytes > this.deps.limits.maxMultipartUploadBytes) {
      throw new PayloadTooLargeError("file too large");
    }
    const id = this.deps.ids.next();
    const extension = extensionForMime(input.mimeType);
    const objectKey = pageObjectKey(input.page, input.section, id, extension);
    const { uploadId } = await this.deps.storage.createMultipart(objectKey, input.mimeType);
    await this.deps.uploads.create(
      { id, objectKey, uploadId, mimeType: input.mimeType, sizeBytes: input.sizeBytes },
      ctx.actor,
    );
    // `uploadId` milik storage tidak dikirim ke client: yang dipakai client adalah id baris.
    return { uploadId: id, partSize: MULTIPART_PART_SIZE };
  }
}

export class PutPageUploadPartUseCase
  implements
    UseCase<
      { id: string; partNumber: number; bytes: Uint8Array },
      { partNumber: number; etag: string }
    >
{
  readonly name = "cms.page_upload.part";
  constructor(private readonly deps: Pick<Deps, "uploads" | "storage" | "detector">) {}

  async execute(input: { id: string; partNumber: number; bytes: Uint8Array }) {
    const upload = await loadUpload(this.deps.uploads, input.id, "pending");
    return putPart(this.deps, upload, input.partNumber, input.bytes);
  }
}

export class CompletePageUploadUseCase
  implements UseCase<{ id: string; parts: { partNumber: number; etag: string }[] }, { id: string }>
{
  readonly name = "cms.page_upload.complete";
  constructor(private readonly deps: Deps) {}

  async execute(
    input: { id: string; parts: { partNumber: number; etag: string }[] },
    ctx: ActionContext,
  ) {
    const upload = await loadUpload(this.deps.uploads, input.id, "pending");
    const { sizeBytes } = await finishMultipart(
      this.deps,
      upload,
      input.parts,
      this.deps.limits.maxMultipartUploadBytes,
    );
    await this.deps.uploads.markReady(upload.id, sizeBytes, ctx.actor);
    return { id: upload.id };
  }
}

/**
 * Membatalkan upload yang sedang berjalan, atau membuang file yang sudah selesai tetapi Save-nya gagal.
 * File yang sudah dipakai section tidak bisa dibuang lewat sini: barisnya sudah di-soft delete saat Save.
 */
export class AbortPageUploadUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "cms.page_upload.abort";
  constructor(private readonly deps: Pick<Deps, "uploads" | "storage">) {}

  async execute(input: { id: string }, ctx: ActionContext) {
    const upload = await loadUpload(this.deps.uploads, input.id);
    if (upload.status === "pending") {
      await this.deps.storage.abortMultipart(upload.objectKey, upload.uploadId);
    } else {
      await this.deps.storage.delete(upload.objectKey);
    }
    await this.deps.uploads.softDelete(upload.id, ctx.actor);
    return { id: upload.id };
  }
}

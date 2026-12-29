import type { AnyPageContent, PageDto, PageStatus, PublicPageDto } from "@khena/shared";
import {
  assertKnownPageSection,
  assertValidPageContent,
  collectFileMarkers,
  collectUploadIds,
  isCatalogueFile,
  maxBytesFor,
  normalizeStorageUrls,
  type Page,
  pageObjectKey,
  pageObjectPrefix,
  replaceFileMarkers,
  replaceUploadMarkers,
  resolveStorageMarkers,
} from "../../domain/cms/page";
import type { PageFilter, PageRepository } from "../../domain/cms/page.repository";
import type { PageUploadRepository } from "../../domain/cms/page-upload.repository";
import {
  BusinessRuleError,
  ConflictError,
  NotFoundError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
} from "../../domain/shared/errors";
import type { Clock } from "../ports/clock.port";
import type { FileStorage } from "../ports/file-storage.port";
import type { FileTypeDetector } from "../ports/file-type-detector.port";
import type { IdGenerator } from "../ports/id-generator.port";
import type { AppLogger } from "../ports/logger.port";
import type { PdfInspector } from "../ports/pdf-inspector.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { applyCatalogueFileMeta, type UploadedCatalogue } from "./catalogue-file";

/** File yang diunggah bersama `data`; `field` = nama field multipart yang dirujuk `@file:<field>`. */
export interface PageUpload {
  field: string;
  bytes: Uint8Array;
  /** Nama file asli dari client; hanya untuk ditampilkan (katalog). */
  fileName?: string;
}

export interface CreatePageInput {
  page: string;
  section: string;
  status: PageStatus;
  /** JSON string; gambar/file baru dirujuk dengan `@file:<field>`. */
  data: string;
  files: PageUpload[];
}

export interface UpdatePageInput {
  id: string;
  page?: string;
  section?: string;
  status?: PageStatus;
  data?: string;
  files: PageUpload[];
}

interface PageDeps {
  pages: PageRepository;
  storage: FileStorage;
}

interface WriteDeps extends PageDeps {
  uploads: PageUploadRepository;
  detector: FileTypeDetector;
  ids: IdGenerator;
  logger: AppLogger;
  pdf: PdfInspector;
  clock: Clock;
}

/** Awalan URL publik storage ("https://cdn/..."), untuk mengubah URL gambar lama kembali ke `storage:`. */
function publicPrefix(storage: FileStorage): string {
  const probe = storage.publicUrl("k");
  return probe.slice(0, probe.length - 1);
}

function resolveData(page: Page, storage: FileStorage): AnyPageContent {
  return resolveStorageMarkers(page.data, (key) => storage.publicUrl(key)) as AnyPageContent;
}

export function toPageDto(page: Page, storage: FileStorage): PageDto {
  return {
    id: page.id,
    page: page.page,
    section: page.section,
    status: page.status,
    data: resolveData(page, storage),
    createdAt: page.createdAt.toISOString(),
    createdBy: page.createdBy,
    updatedAt: page.updatedAt.toISOString(),
    updatedBy: page.updatedBy,
  };
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    throw new BusinessRuleError("data is not valid JSON");
  }
}

/**
 * Menyiapkan `data` untuk disimpan: parse, cek bentuk, cek file (tipe dari isi, ukuran), upload,
 * lalu ganti `@file:` menjadi `storage:<key>`. Semua validasi selesai SEBELUM upload pertama, kecuali
 * meta katalog PDF (dihitung dari file yang baru diupload; gagal berarti upload dibuang lagi).
 * `stored` = `data` baris yang sudah tersimpan (null saat create).
 */
async function prepareData(
  deps: WriteDeps,
  page: string,
  section: string,
  raw: string,
  files: PageUpload[],
  stored: unknown,
): Promise<{ data: unknown; uploadedKeys: string[]; uploadIds: string[] }> {
  const received = normalizeStorageUrls(parseJson(raw), publicPrefix(deps.storage));
  const uploadIds = collectUploadIds(received);
  const parsed = await resolveUploadMarkers(deps, page, section, received, uploadIds);
  const markers = collectFileMarkers(parsed);
  const byField = new Map(files.map((file) => [file.field, file]));
  if (byField.size !== files.length) throw new BusinessRuleError("duplicate file field");
  for (const marker of markers) {
    if (!byField.has(marker)) throw new BusinessRuleError(`no file uploaded for ${marker}`);
  }
  const unused = files.filter((file) => !markers.includes(file.field)).map((file) => file.field);
  if (unused.length > 0) {
    throw new BusinessRuleError(`file not referenced in data: ${unused.join(", ")}`);
  }
  assertValidPageContent(page, section, parsed);

  const detected: (PageUpload & { ext: string; mime: string })[] = [];
  for (const file of files) {
    if (file.bytes.byteLength === 0) throw new BusinessRuleError(`file ${file.field} is empty`);
    const type = await deps.detector.detect(file.bytes);
    const limit = type ? maxBytesFor(page, section, type.mime) : null;
    if (!type || limit === null) throw new UnsupportedMediaTypeError("unsupported file type");
    if (file.bytes.byteLength > limit) throw new PayloadTooLargeError("file too large");
    detected.push({ ...file, ext: type.ext, mime: type.mime });
  }

  const keys = new Map<string, string>();
  const uploadedKeys: string[] = [];
  const uploads: UploadedCatalogue[] = [];
  try {
    for (const file of detected) {
      const key = pageObjectKey(page, section, deps.ids.next(), file.ext);
      await deps.storage.put(key, file.bytes, file.mime);
      uploadedKeys.push(key);
      keys.set(file.field, key);
      uploads.push({
        key,
        bytes: file.bytes,
        fileName: file.fileName ?? "catalogue.pdf",
        mime: file.mime,
      });
    }
    let data = replaceFileMarkers(parsed, keys);
    if (isCatalogueFile(page, section)) {
      data = await applyCatalogueFileMeta(deps, { data, uploads, stored });
    }
    return { data, uploadedKeys, uploadIds };
  } catch (error) {
    await discardUploads(deps, uploadedKeys);
    throw error;
  }
}

/** `@upload:<id>` → objek yang sudah selesai diunggah bertahap untuk section yang sama. */
async function resolveUploadMarkers(
  deps: WriteDeps,
  page: string,
  section: string,
  data: unknown,
  uploadIds: string[],
): Promise<unknown> {
  const keys = new Map<string, string>();
  for (const id of uploadIds) {
    const upload = await deps.uploads.findById(id);
    if (
      upload?.status !== "ready" ||
      !upload.objectKey.startsWith(pageObjectPrefix(page, section))
    ) {
      throw new BusinessRuleError("upload not found");
    }
    keys.set(id, upload.objectKey);
  }
  return replaceUploadMarkers(data, keys);
}

/**
 * File sudah menjadi milik section: barisnya ditutup supaya tidak bisa dibatalkan lagi. Best effort:
 * section sudah tersimpan, jadi kegagalan di sini tidak boleh memicu pembuangan file.
 */
async function closeUploads(deps: WriteDeps, ids: string[], ctx: ActionContext): Promise<void> {
  for (const id of ids) {
    try {
      await deps.uploads.softDelete(id, ctx.actor);
    } catch (error) {
      deps.logger.warn({ type: "cms", uploadId: id, error }, "failed to close page upload");
    }
  }
}

/** Best effort: upload dari request yang gagal disimpan tidak boleh menjadi file yatim. */
async function discardUploads(deps: WriteDeps, keys: string[]): Promise<void> {
  for (const key of keys) {
    try {
      await deps.storage.delete(key);
    } catch (error) {
      deps.logger.warn({ type: "cms", key, error }, "failed to discard uploaded page file");
    }
  }
}

export class CreatePageUseCase implements UseCase<CreatePageInput, PageDto> {
  readonly name = "cms.page.create";
  constructor(private readonly deps: WriteDeps) {}

  async execute(input: CreatePageInput, ctx: ActionContext): Promise<PageDto> {
    const page = input.page.trim();
    const section = input.section.trim();
    assertKnownPageSection(page, section);
    // Cek duplikat sebelum upload supaya kasus 409 tidak menaikkan file sama sekali.
    if (await this.deps.pages.findByPageSection(page, section)) {
      throw new ConflictError("page section already exists");
    }
    const { data, uploadedKeys, uploadIds } = await prepareData(
      this.deps,
      page,
      section,
      input.data,
      input.files,
      null,
    );
    try {
      const created = await this.deps.pages.create(
        { id: this.deps.ids.next(), page, section, status: input.status, data },
        ctx.actor,
      );
      await closeUploads(this.deps, uploadIds, ctx);
      return toPageDto(created, this.deps.storage);
    } catch (error) {
      await discardUploads(this.deps, uploadedKeys);
      throw error;
    }
  }
}

export class UpdatePageUseCase implements UseCase<UpdatePageInput, PageDto> {
  readonly name = "cms.page.update";
  constructor(private readonly deps: WriteDeps) {}

  async execute(input: UpdatePageInput, ctx: ActionContext): Promise<PageDto> {
    const existing = await this.deps.pages.findById(input.id);
    if (!existing) throw new NotFoundError("page not found");
    if (
      (input.page !== undefined && input.page.trim() !== existing.page) ||
      (input.section !== undefined && input.section.trim() !== existing.section)
    ) {
      throw new BusinessRuleError("page and section cannot be changed");
    }
    if (input.files.length > 0 && input.data === undefined) {
      throw new BusinessRuleError("files require data");
    }
    // Tidak ada yang berubah: jangan sentuh DB supaya updatedAt tidak ikut berubah.
    if (input.data === undefined && input.status === undefined) {
      return toPageDto(existing, this.deps.storage);
    }

    let data: unknown;
    let uploadedKeys: string[] = [];
    let uploadIds: string[] = [];
    if (input.data !== undefined) {
      // `data` menggantikan seluruh isi lama (bukan merge). Objek lama yang tidak dirujuk lagi
      // sengaja tidak dihapus dari storage.
      const prepared = await prepareData(
        this.deps,
        existing.page,
        existing.section,
        input.data,
        input.files,
        existing.data,
      );
      data = prepared.data;
      uploadedKeys = prepared.uploadedKeys;
      uploadIds = prepared.uploadIds;
    }
    try {
      const updated = await this.deps.pages.update(
        existing.id,
        { status: input.status, data },
        ctx.actor,
      );
      await closeUploads(this.deps, uploadIds, ctx);
      return toPageDto(updated, this.deps.storage);
    } catch (error) {
      await discardUploads(this.deps, uploadedKeys);
      throw error;
    }
  }
}

export class ListPagesUseCase implements UseCase<PageFilter, PageDto[]> {
  readonly name = "cms.page.list";
  constructor(private readonly deps: PageDeps) {}

  async execute(input: PageFilter): Promise<PageDto[]> {
    const rows = await this.deps.pages.list(input);
    return rows.map((row) => toPageDto(row, this.deps.storage));
  }
}

export class GetPageUseCase implements UseCase<{ id: string }, PageDto> {
  readonly name = "cms.page.get";
  constructor(private readonly deps: PageDeps) {}

  async execute(input: { id: string }): Promise<PageDto> {
    const page = await this.deps.pages.findById(input.id);
    if (!page) throw new NotFoundError("page not found");
    return toPageDto(page, this.deps.storage);
  }
}

/** Storefront: hanya section `published`, gambar sudah berupa URL publik. */
export class ListPublicPagesUseCase
  implements UseCase<{ page?: string; section?: string }, PublicPageDto[]>
{
  readonly name = "cms.public_page.list";
  constructor(private readonly deps: PageDeps) {}

  async execute(input: { page?: string; section?: string }): Promise<PublicPageDto[]> {
    const rows = await this.deps.pages.list({ ...input, status: "published" });
    return rows.map((row) => ({
      id: row.id,
      page: row.page,
      section: row.section,
      data: resolveData(row, this.deps.storage),
    }));
  }
}

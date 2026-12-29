import type { PageDto, PageStatus } from "@khena/shared";
import { detectSourceType } from "../media/detect-source-type";
import { sendParts } from "../media/send-parts";
import type { UploadSource } from "../ports/media-repository.port";
import type { PageFilePart, PageRepository } from "../ports/page-repository.port";
import { AppError } from "../shared/app-error";

export const listPages = (repo: PageRepository) => repo.list();

/**
 * Pengumpul file untuk satu request. Setiap gambar baru ditukar menjadi penanda `@file:fN` dan
 * file-nya dicatat; key hanya lahir saat dirujuk sehingga pasangan penanda/file selalu cocok.
 */
export function createFileCollector() {
  const files: PageFilePart[] = [];
  let counter = 0;
  return {
    /** `url` = URL lama yang sudah tersimpan; `file` = gambar baru (menang atas URL lama). */
    ref(value: { url: string; file?: File | null }): string {
      if (!value.file) return value.url;
      const key = `f${counter++}`;
      files.push({ key, file: value.file });
      return `@file:${key}`;
    },
    files,
  };
}

export interface UpsertSectionInput {
  existingId: string | undefined;
  page: string;
  section: string;
  status: PageStatus;
  data: unknown;
  files: PageFilePart[];
}

/** Batas gambar yang ikut di request Save (backend: 5 MB per gambar). */
const INLINE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
/** Batas TOTAL gambar di satu request, supaya banyak slide sekaligus tidak memenuhi memori server. */
const INLINE_TOTAL_MAX_BYTES = 10 * 1024 * 1024;
const PAGE_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

interface UploadedFiles {
  data: unknown;
  files: PageFilePart[];
  uploadIds: string[];
}

/**
 * Gambar besar diunggah bertahap lebih dulu (K71) dan penandanya diganti dari `@file:<key>` menjadi
 * `@upload:<id>`. Katalog selalu satu request karena backend membaca PDF-nya (K70).
 */
async function uploadLargeFiles(
  repo: PageRepository,
  toSource: (file: File) => UploadSource,
  input: UpsertSectionInput,
): Promise<UploadedFiles> {
  if (input.page === "catalogue") return { data: input.data, files: input.files, uploadIds: [] };
  const files: PageFilePart[] = [];
  const uploadIds: string[] = [];
  let json = JSON.stringify(input.data);
  let inlineBytes = 0;
  try {
    for (const part of input.files) {
      const { size } = part.file;
      if (size <= INLINE_IMAGE_MAX_BYTES && inlineBytes + size <= INLINE_TOTAL_MAX_BYTES) {
        inlineBytes += size;
        files.push(part);
        continue;
      }
      const source = toSource(part.file);
      const { uploadId, partSize } = await repo.initUpload({
        page: input.page,
        section: input.section,
        mimeType: await detectSourceType(source, PAGE_IMAGE_MIME_TYPES),
        sizeBytes: size,
      });
      uploadIds.push(uploadId);
      const parts = await sendParts(source, partSize, (partNumber, bytes) =>
        repo.uploadPart(uploadId, partNumber, bytes),
      );
      await repo.completeUpload(uploadId, parts);
      json = json.replaceAll(`"@file:${part.key}"`, `"@upload:${uploadId}"`);
    }
  } catch (error) {
    await abortUploads(repo, uploadIds);
    throw error;
  }
  return { data: JSON.parse(json), files, uploadIds };
}

/** Best effort: error asli yang dilempar ke pemanggil. */
async function abortUploads(repo: PageRepository, ids: string[]): Promise<void> {
  for (const id of ids) await repo.abortUpload(id).catch(() => undefined);
}

export async function saveSection(
  repo: PageRepository,
  toSource: (file: File) => UploadSource,
  input: UpsertSectionInput,
): Promise<PageDto> {
  const { data, files, uploadIds } = await uploadLargeFiles(repo, toSource, input);
  try {
    return await upsertPageSection(repo, { ...input, data, files });
  } catch (error) {
    await abortUploads(repo, uploadIds);
    throw error;
  }
}

/**
 * Upsert satu section. Baris lahir saat Save pertama (POST); selanjutnya PATCH. Bila POST
 * ditolak 409 (baris dibuat admin lain / cache basi), baris dicari ulang lalu di-PATCH.
 */
async function upsertPageSection(
  repo: PageRepository,
  input: UpsertSectionInput,
): Promise<PageDto> {
  const body = { status: input.status, data: input.data, files: input.files };
  if (input.existingId) return repo.update(input.existingId, body);
  try {
    return await repo.create({ page: input.page, section: input.section, ...body });
  } catch (err) {
    if (!(err instanceof AppError) || err.status !== 409) throw err;
    const [existing] = await repo.list(input.page, input.section);
    if (!existing) throw err;
    return repo.update(existing.id, body);
  }
}

/** Toggle publish: hanya mengirim `status`, tidak ikut `data`. */
export const setPageStatus = (repo: PageRepository, id: string, status: PageStatus) =>
  repo.update(id, { status });

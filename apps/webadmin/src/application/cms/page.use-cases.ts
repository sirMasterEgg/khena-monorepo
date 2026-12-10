import type { PageDto, PageStatus } from "@khena/shared";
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

/**
 * Upsert satu section. Baris lahir saat Save pertama (POST); selanjutnya PATCH. Bila POST
 * ditolak 409 (baris dibuat admin lain / cache basi), baris dicari ulang lalu di-PATCH.
 */
export async function upsertPageSection(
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

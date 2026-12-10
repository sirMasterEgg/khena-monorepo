import type { PageDto, PageStatus } from "@khena/shared";

/** File upload untuk satu section; `key` dirujuk dari `data` lewat penanda `@file:<key>`. */
export interface PageFilePart {
  key: string;
  file: File;
}

export interface SavePageInput {
  page?: string;
  section?: string;
  status?: PageStatus;
  /** Objek JS biasa; adapter yang mengubahnya menjadi string JSON multipart. */
  data?: unknown;
  files?: PageFilePart[];
}

export interface PageRepository {
  /** Tidak dipaginasi; section draft ikut dikembalikan. */
  list(page?: string, section?: string): Promise<PageDto[]>;
  create(input: SavePageInput & { page: string; section: string }): Promise<PageDto>;
  /** `data` MENGGANTIKAN seluruh isi lama (bukan merge). */
  update(id: string, input: SavePageInput): Promise<PageDto>;
}

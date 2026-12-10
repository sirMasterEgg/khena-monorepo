import type { PageStatus } from "@khena/shared";
import type { Actor } from "../shared/actor";
import type { Page } from "./page";

export interface NewPage {
  id: string;
  page: string;
  section: string;
  status: PageStatus;
  data: unknown;
}

export interface PagePatch {
  status?: PageStatus;
  data?: unknown;
}

export interface PageFilter {
  page?: string;
  section?: string;
  status?: PageStatus;
}

/** Semua query baca hanya mengembalikan baris yang belum di-soft delete. */
export interface PageRepository {
  findById(id: string): Promise<Page | null>;
  findByPageSection(page: string, section: string): Promise<Page | null>;
  /** Tanpa paginasi (jumlah section dibatasi PageContentMap); urut page lalu section. */
  list(filter: PageFilter): Promise<Page[]>;
  create(data: NewPage, actor: Actor): Promise<Page>;
  update(id: string, patch: PagePatch, actor: Actor): Promise<Page>;
}

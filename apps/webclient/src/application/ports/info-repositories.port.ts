import type { CareerDetail, CareerSummary } from "../../domain/entities/career";
import type {
  AssemblyManual,
  CatalogueFile,
  ContractProject,
  QaItem,
  QaPageKey,
} from "../../domain/entities/info-content";
import type { PageMeta } from "../../domain/entities/pagination";

/** Konten CMS halaman info. Tidak pernah melempar: gagal berarti daftar kosong. */
export interface InfoContentRepository {
  getQaItems(page: QaPageKey): Promise<QaItem[]>;
  getManuals(): Promise<AssemblyManual[]>;
  getContractProjects(): Promise<ContractProject[]>;
  /** null = belum ada katalog yang diterbitkan. */
  getCatalogue(): Promise<CatalogueFile | null>;
}

export interface CareerListQuery {
  page?: number;
  limit?: number;
}

export interface CareerListPage {
  items: CareerSummary[];
  meta: PageMeta;
}

/** Lowongan terbuka untuk `/info/career` (server component). */
export interface CareerListRepository {
  list(query: CareerListQuery): Promise<CareerListPage>;
}

/** Detail satu lowongan, diminta dari browser setelah pengguna mengklik lowongan. */
export interface CareerDetailRepository {
  getByIdOrSlug(idOrSlug: string, signal?: AbortSignal): Promise<CareerDetail>;
}

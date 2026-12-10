/**
 * Lowongan dari API publik `GET /api/careers`. Relasi `department` dan `employmentType`
 * diratakan menjadi nama saja karena UI tidak memakai id-nya.
 */
export type CareerSummary = {
  id: string;
  slug: string;
  positionTitle: string;
  /** Mis. "Full-time". Kosong bila relasi belum diisi admin. */
  employmentType: string;
  department: string;
  location: string;
};

/** Tambahan dari `GET /api/careers/:idOrSlug`. */
export type CareerDetail = CareerSummary & {
  roleDescription: string;
  requirements: string;
  benefits?: string;
};

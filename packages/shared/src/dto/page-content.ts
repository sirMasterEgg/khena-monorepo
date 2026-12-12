/**
 * Bentuk kolom `data` tabel `pages`, per kombinasi page + section (kontrak admin CMS <-> storefront).
 * Disalin dari backend lama (`page-content.model.ts`); TypeScript murni tanpa runtime.
 *
 * Field yang di data contoh berisi string kosong ("") tetap wajib ada: yang opsional adalah isinya,
 * bukan keberadaan key-nya. Setiap `updatedAt` di dalam `data` adalah tanggal "YYYY-MM-DD" yang
 * diisi admin, terpisah dari `updatedAt` milik baris `pages`.
 */

/** URL gambar / file. Saat dikirim admin boleh berupa penanda `@file:<namaField>` untuk upload baru. */
type MediaUrl = string;

/** Status publikasi, sama dengan kolom `status` pada tabel `pages`. */
export type PageContentStatus = "draft" | "published";

/* ── Section tanya-jawab: faq, care, shipping, returns ──────────────── */

/** Satu pasang tanya-jawab. `category` boleh "" kalau tidak dikelompokkan. */
export interface QnaItem {
  id: string;
  question: string;
  answer: string;
  category: string;
  updatedAt: string;
}

export interface QnaSectionData {
  items: QnaItem[];
}

/* ── assembly / manuals ─────────────────────────────────────────────── */

/** Satu manual PDF. `fileSize` berupa teks siap tampil ("700 KB"). `productSku` boleh "". */
export interface AssemblyManual {
  id: string;
  fileUrl: MediaUrl;
  fileName: string;
  fileSize: string;
  productSku: string;
  productName: string;
  updatedAt: string;
}

export interface AssemblyManualsData {
  manuals: AssemblyManual[];
}

/* ── contract / projects ────────────────────────────────────────────── */

/** Satu proyek contract. `status` milik proyek, terpisah dari status baris `pages`. */
export interface ContractProject {
  id: string;
  field: string;
  description: string;
  status: PageContentStatus;
  updatedAt: string;
}

export interface ContractProjectsData {
  projects: ContractProject[];
}

/* ── catalogue / file ───────────────────────────────────────────────── */

/**
 * Katalog PDF storefront. `sizeBytes` & `pageCount` diisi backend, nilai dari client diabaikan.
 * Begitu juga `fileName` dan `updatedAt` (ISO 8601, bukan tanggal isian admin seperti section lain).
 */
export interface CatalogueFileData {
  edition: string;
  fileUrl: MediaUrl;
  fileName: string;
  sizeBytes: number;
  pageCount: number;
  updatedAt: string;
  /** Gambar halaman pertama (K58). Kosong/tidak ada: storefront memakai sampul bawaan. */
  thumbnailUrl?: MediaUrl;
}

/* ── home ───────────────────────────────────────────────────────────── */

/** Hero atas maupun bawah; bentuknya identik. */
export interface HeroSectionData {
  eyebrow: string;
  headline: string;
  image: { url: MediaUrl; alt: string };
  ctaLabel: string;
  ctaHref: string;
}

export interface CraftmanshipSlide {
  title: string;
  body: string;
  image: MediaUrl;
}

/** Slider craftmanship. `intervalMs` = jeda auto-play antar slide. */
export interface CraftmanshipSectionData {
  eyebrow: string;
  slides: CraftmanshipSlide[];
  intervalMs: number;
  ctaLabel: string;
  ctaHref: string;
}

/** Gambar dengan alt text. */
export interface PageImage {
  url: MediaUrl;
  alt: string;
}

export interface SignatureCollectionData {
  title: string;
  image: PageImage;
}

/** Hanya menyimpan referensi; detail produk diambil frontend lewat API produk. */
export interface DesignedForLifeData {
  productIds: string[];
}

/* ── Peta page -> section -> bentuk data ────────────────────────────── */

export interface PageContentMap {
  home: {
    mainHero: HeroSectionData;
    bottomHero: HeroSectionData;
    craftmanship: CraftmanshipSectionData;
    signatureCollection: SignatureCollectionData;
    designedForLife: DesignedForLifeData;
  };
  faq: { items: QnaSectionData };
  care: { items: QnaSectionData };
  shipping: { items: QnaSectionData };
  returns: { items: QnaSectionData };
  assembly: { manuals: AssemblyManualsData };
  contract: { projects: ContractProjectsData };
  catalogue: { file: CatalogueFileData };
}

export type PageName = keyof PageContentMap;

export type PageSectionName<P extends PageName = PageName> = keyof PageContentMap[P] & string;

export type PageContent<P extends PageName, S extends PageSectionName<P>> = PageContentMap[P][S];

/** Gabungan semua bentuk `data` yang dikenal. */
export type AnyPageContent = {
  [P in PageName]: PageContentMap[P][keyof PageContentMap[P]];
}[PageName];

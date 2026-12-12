/** Konten halaman /info/[slug] yang berasal dari CMS (`GET /api/pages`). */

export type QaItem = {
  id: string;
  question: string;
  answer: string;
  /** Kosong berarti tidak dikelompokkan. */
  category: string;
  updatedAt: string;
};

export type QaPageKey = "faq" | "care" | "shipping" | "returns";

export type AssemblyManual = {
  id: string;
  fileUrl: string;
  fileName: string;
  /** Teks siap tampil, mis. "700 KB": jangan diformat ulang. */
  fileSize: string;
  /** Boleh kosong. */
  productSku: string;
  productName: string;
  updatedAt: string;
};

/** Katalog PDF dari CMS (K34). Ukuran dan jumlah halaman dihitung backend. */
export type CatalogueFile = {
  edition: string;
  fileUrl: string;
  fileName: string;
  sizeBytes: number;
  pageCount: number;
  /** Gambar halaman pertama; "" kalau tidak ada. */
  thumbnailUrl: string;
};

export type ContractProject = {
  id: string;
  field: string;
  description: string;
  updatedAt: string;
};

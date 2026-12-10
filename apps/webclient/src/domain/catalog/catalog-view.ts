/**
 * Bentuk data katalog yang dipakai tampilan storefront baru. Backend (instruksi 11 §6) mengirim
 * bentuk storefront lama (`Public*Dto` di @khena/shared); adapter HttpCatalogRepository memetakannya
 * ke tipe-tipe ini supaya komponen tidak perlu berubah.
 */
export interface CatalogCategory {
  id: string;
  name: string;
  slug: string;
}

export interface CatalogImage {
  url: string;
  altText: string | null;
}

export interface CatalogProductSummary {
  id: string;
  slug: string;
  name: string;
  category: CatalogCategory;
  image: CatalogImage | null;
  /** Harga yang dibayar. */
  price: number;
  /** Harga sebelum diskon; null kalau tidak ada diskon. */
  compareAtPrice: number | null;
  inStock: boolean;
}

export interface CatalogVariant {
  id: string;
  sku: string;
  color: { name: string; hexCode: string } | null;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  images: CatalogImage[];
}

export interface CatalogProductDetail {
  id: string;
  slug: string;
  name: string;
  description: string;
  materials: string | null;
  category: CatalogCategory;
  dimensions: {
    weightGrams: number;
    depthCm: number | null;
    widthCm: number | null;
    heightCm: number | null;
  };
  images: CatalogImage[];
  variants: CatalogVariant[];
}

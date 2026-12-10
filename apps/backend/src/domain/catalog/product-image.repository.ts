import type { Actor } from "../shared/actor";
import type { ProductImage } from "./product-image";

export interface NewProductImage {
  id: string;
  productId: string;
  variantId: string | null;
  mediaId?: string | null;
  objectKey: string;
  mimeType: string;
  sizeBytes: number;
  altText: string | null;
  sortOrder: number;
}

export interface ProductImagePatch {
  altText?: string | null;
  sortOrder?: number;
  variantId?: string | null;
}

/**
 * Soft delete hanya menandai baris. Objek di storage TIDAK dihapus (jejak audit lengkap, sama
 * dengan media di aplikasi lama).
 */
export interface ProductImageRepository {
  /** Gambar aktif produk, urut sortOrder lalu waktu dibuat. */
  listByProduct(productId: string): Promise<ProductImage[]>;
  findById(id: string): Promise<ProductImage | null>;
  createMany(data: NewProductImage[], actor: Actor): Promise<ProductImage[]>;
  update(id: string, patch: ProductImagePatch, actor: Actor): Promise<ProductImage>;
  softDelete(id: string, actor: Actor): Promise<void>;
  softDeleteByProduct(productId: string, actor: Actor): Promise<void>;
  /** Gambar aktif dari media library milik satu varian (variantId null = gambar umum produk). */
  softDeleteMediaImages(productId: string, variantId: string | null, actor: Actor): Promise<void>;
  /** sortOrder terbesar yang dipakai produk ini, atau -1 kalau belum ada gambar. */
  maxSortOrder(productId: string): Promise<number>;
}

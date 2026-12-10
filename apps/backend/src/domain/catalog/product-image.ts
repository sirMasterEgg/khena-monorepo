export interface ProductImage {
  id: string;
  productId: string;
  /** null = gambar umum produk. */
  variantId: string | null;
  /** Terisi kalau berasal dari media library. */
  mediaId: string | null;
  objectKey: string;
  mimeType: string;
  sizeBytes: number;
  altText: string | null;
  sortOrder: number;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
}

/** Tipe gambar yang boleh diunggah (dicek dari isi file, bukan dari nama/klaim client). */
export const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGES_PER_UPLOAD = 10;

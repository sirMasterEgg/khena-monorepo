import type {
  CategoryStatus,
  ProductStatus,
  StockMovementReason,
  VariantVisibility,
} from "@khena/shared";

export interface CatalogAudit {
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
  deletedBy: string | null;
}

export interface StoredCategory extends CatalogAudit {
  id: string;
  name: string;
  slug: string;
  status: CategoryStatus;
  sortOrder: number;
}
export interface StoredColor extends CatalogAudit {
  id: string;
  name: string;
  hexCode: string;
}
export interface StoredProduct extends CatalogAudit {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  baseSku: string;
  description: string;
  materials: string | null;
  status: ProductStatus;
  weightGrams: number;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  minStockAlert: number;
}
export interface StoredVariant extends CatalogAudit {
  id: string;
  productId: string;
  sku: string;
  colorId: string | null;
  price: number;
  compareAtPrice: number | null;
  visibility: VariantVisibility;
  sortOrder: number;
}
/** Ledger: append-only, tanpa updatedAt/deletedBy. */
export interface StoredMovement {
  id: string;
  variantId: string;
  quantity: number;
  reason: StockMovementReason;
  referenceId: string | null;
  note: string | null;
  createdAt: Date;
  createdBy: string;
}
export interface StoredImage extends CatalogAudit {
  id: string;
  productId: string;
  variantId: string | null;
  objectKey: string;
  mimeType: string;
  sizeBytes: number;
  altText: string | null;
  sortOrder: number;
}

/**
 * Data bersama semua fake repository katalog, supaya relasi (kategori ↔ produk ↔ varian ↔ stok)
 * konsisten tanpa database. Baris yang di-soft delete tetap disimpan (`deletedBy` terisi).
 */
export class InMemoryCatalogStore {
  readonly categories: StoredCategory[] = [];
  readonly colors: StoredColor[] = [];
  readonly products: StoredProduct[] = [];
  readonly variants: StoredVariant[] = [];
  readonly movements: StoredMovement[] = [];
  readonly images: StoredImage[] = [];
  /** Waktu tetap; ditambah 1 ms setiap pemanggilan supaya urutan kronologis tetap terjaga. */
  private tick = Date.parse("2026-01-01T00:00:00.000Z");

  now(): Date {
    this.tick += 1;
    return new Date(this.tick);
  }

  nextId(): string {
    return crypto.randomUUID();
  }
}

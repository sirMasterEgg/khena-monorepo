import type {
  CategoryStatus,
  CollectionStatus,
  ProductStatus,
  StockMovementReason,
  VariantVisibility,
} from "@khena/shared";
import type {
  CareInstruction,
  CareInstructionRecord,
} from "../../src/domain/catalog/care-instruction";

export interface CatalogAudit {
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
  deletedBy: string | null;
}

export interface StoredRoomType extends CatalogAudit {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
}
export interface StoredFinish extends CatalogAudit {
  id: string;
  name: string;
}
export interface StoredCategory extends CatalogAudit {
  id: string;
  roomTypeId: string;
  name: string;
  slug: string;
  status: CategoryStatus;
  sortOrder: number;
}
export interface StoredColor extends CatalogAudit {
  id: string;
  name: string;
  hexCode: string;
  finishId?: string | null;
  swatchMediaId?: string | null;
  notes?: string | null;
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
  depthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  productDimensionMediaId?: string | null;
  boxWidthCm?: number | null;
  boxDepthCm?: number | null;
  boxHeightCm?: number | null;
  boxWeightGrams?: number | null;
  boxDimensionMediaId?: string | null;
  minStockAlert: number;
}
export interface StoredVariant extends CatalogAudit {
  id: string;
  productId: string;
  sku: string;
  colorId: string | null;
  price: number;
  compareAtPrice: number | null;
  discountPercent?: number | null;
  capitalPrice?: number;
  marketplacePrice?: number | null;
  visibility: VariantVisibility;
  sortOrder: number;
}
export interface StoredCollection extends CatalogAudit {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  coverMediaId: string | null;
  bannerMediaId: string | null;
  status: CollectionStatus;
}
export interface StoredCollectionItem extends CatalogAudit {
  id: string;
  collectionId: string;
  variantId: string;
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
  unitCost?: number | null;
  createdAt: Date;
  createdBy: string;
}
export interface StoredImage extends CatalogAudit {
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

/**
 * Data bersama semua fake repository katalog, supaya relasi (kategori ↔ produk ↔ varian ↔ stok)
 * konsisten tanpa database. Baris yang di-soft delete tetap disimpan (`deletedBy` terisi).
 */
export class InMemoryCatalogStore {
  readonly roomTypes: StoredRoomType[] = [];
  readonly finishes: StoredFinish[] = [];
  /** Kolom audit opsional: test lain cukup mengisi id, teks, dan urutan. */
  readonly careInstructions: (CareInstruction &
    Partial<Omit<CareInstructionRecord, keyof CareInstruction>> & { deletedBy?: string })[] = [];
  readonly categories: StoredCategory[] = [];
  readonly colors: StoredColor[] = [];
  readonly products: StoredProduct[] = [];
  readonly variants: StoredVariant[] = [];
  readonly movements: StoredMovement[] = [];
  readonly collections: StoredCollection[] = [];
  readonly collectionItems: StoredCollectionItem[] = [];
  readonly productMedia: {
    id: string;
    productId: string;
    mediaId: string;
    sortOrder: number;
    deletedBy: string | null;
  }[] = [];
  readonly productCareInstructions: {
    id: string;
    productId: string;
    careInstructionId: string;
    deletedBy: string | null;
  }[] = [];
  readonly images: StoredImage[] = [];
  /** Waktu tetap; ditambah 1 ms setiap pemanggilan supaya urutan kronologis tetap terjaga. */
  private tick = Date.parse("2026-01-01T00:00:00.000Z");

  /** Room type bawaan untuk fixture test yang tidak peduli room type. */
  defaultRoomType(): StoredRoomType {
    const existing = this.roomTypes.find((r) => r.slug === "general" && r.deletedBy === null);
    if (existing) return existing;
    const at = this.now();
    const row: StoredRoomType = {
      id: this.nextId(),
      name: "General",
      slug: "general",
      sortOrder: 0,
      createdAt: at,
      createdBy: "system",
      updatedAt: at,
      updatedBy: "system",
      deletedBy: null,
    };
    this.roomTypes.push(row);
    return row;
  }

  now(): Date {
    this.tick += 1;
    return new Date(this.tick);
  }

  nextId(): string {
    return crypto.randomUUID();
  }
}

import type {
  CategoryStatus,
  ProductStatus,
  StockMovementReason,
  VariantVisibility,
} from "../enums";
import type { AuditDto } from "./access";
import type { MediaFileDto } from "./media";

// ---------- Admin ----------

export interface CategoryDto extends AuditDto {
  id: string;
  name: string;
  slug: string;
  status: CategoryStatus;
  sortOrder: number;
  productCount: number;
  /** Lama: roomType. Wajib sejak instruksi 11. */
  roomType: { id: string; name: string };
}

export interface ColorDto extends AuditDto {
  id: string;
  name: string;
  hexCode: string; // "#RRGGBB"
  /** Lama: finishesId + finishes. */
  finish: { id: string; name: string } | null;
  /** Lama: swatchPhoto. */
  swatch: MediaFileDto | null;
  notes: string | null;
}

export interface ProductImageDto {
  id: string;
  url: string;
  altText: string | null;
  variantId: string | null;
  /** Terisi kalau gambar berasal dari media library. */
  mediaId: string | null;
  sortOrder: number;
}

export interface AdminVariantDto extends AuditDto {
  id: string;
  sku: string;
  color: { id: string; name: string; hexCode: string } | null;
  price: number;
  /** Dihitung server dari price + discountPercent. */
  compareAtPrice: number | null;
  discountPercent: number | null;
  capitalPrice: number;
  marketplacePrice: number | null;
  visibility: VariantVisibility;
  sortOrder: number;
  stock: number;
}

export interface AdminProductListItemDto {
  id: string;
  name: string;
  slug: string;
  baseSku: string;
  status: ProductStatus;
  category: { id: string; name: string };
  variantCount: number;
  totalStock: number;
  minPrice: number | null;
  maxPrice: number | null;
  thumbnailUrl: string | null;
  updatedAt: string;
  updatedBy: string;
}

export interface AdminProductDetailDto extends AuditDto {
  id: string;
  name: string;
  slug: string;
  baseSku: string;
  description: string;
  materials: string | null;
  status: ProductStatus;
  category: { id: string; name: string };
  weightGrams: number;
  depthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  minStockAlert: number;
  /** Dimensi dus. Lama: boxDimension. */
  boxDimension: {
    widthCm: number | null;
    depthCm: number | null;
    heightCm: number | null;
    weightGrams: number | null;
    media: MediaFileDto | null;
  };
  productDimensionMedia: MediaFileDto | null;
  /** Showcase produk dari media library, urut. */
  media: MediaFileDto[];
  careInstructions: CareInstructionDto[];
  variants: AdminVariantDto[];
  images: ProductImageDto[];
}

/** Lama: ProductStats. */
export interface ProductStatsDto {
  totalProducts: number;
  totalInventory: number;
  totalOutOfStock: number;
  totalPublished: number;
  totalDraft: number;
  totalScheduled: number;
  totalArchived: number;
}

/** Hasil POST /admin/products/bulk. `row` = nomor baris di file (header = 1). */
export interface ProductImportResultDto {
  total: number;
  success: number;
  failed: number;
  results: {
    row: number;
    baseSku: string;
    status: "success" | "failed";
    productId?: string;
    error?: string;
  }[];
}

export interface StockMovementDto {
  id: string;
  variantId: string;
  quantity: number;
  reason: StockMovementReason;
  referenceId: string | null;
  note: string | null;
  balanceAfter: number;
  createdAt: string;
  createdBy: string;
}

// ---------- Publik (storefront) ----------

export interface PublicCategoryDto {
  id: string;
  name: string;
  slug: string;
}

export interface PublicImageDto {
  url: string;
  altText: string | null;
}

export interface PublicProductSummaryDto {
  id: string;
  slug: string;
  name: string;
  category: PublicCategoryDto;
  image: PublicImageDto | null;
  /** Harga varian visible termurah. */
  price: number;
  compareAtPrice: number | null;
  inStock: boolean;
}

export interface PublicVariantDto {
  id: string;
  sku: string;
  color: { name: string; hexCode: string } | null;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  images: PublicImageDto[];
}

export interface PublicProductDetailDto {
  id: string;
  slug: string;
  name: string;
  description: string;
  materials: string | null;
  category: PublicCategoryDto;
  dimensions: {
    weightGrams: number;
    depthCm: number | null;
    widthCm: number | null;
    heightCm: number | null;
  };
  images: PublicImageDto[];
  variants: PublicVariantDto[];
}

// ---------- Taksonomi katalog lanjutan (instruksi 11) ----------

/** Lama: roomTypes (khena-backpanel `src/api/roomTypes.ts`). */
export interface RoomTypeDto extends AuditDto {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  categoryCount: number;
}

/** Lama: finishes. */
export interface FinishDto extends AuditDto {
  id: string;
  name: string;
}

/** Lama: careInstructions. */
export interface CareInstructionDto {
  id: string;
  instruction: string;
  sortOrder: number;
}

/** Lama: CategoryStats. */
export interface CategoryStatsDto {
  totalCategories: number;
  publishedCategories: number;
  draftCategories: number;
  roomGroups: number;
}

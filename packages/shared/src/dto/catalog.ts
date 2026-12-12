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
// Bentuk mengikuti skema zod storefront lama (khena-website/infrastructure/api/schemas) — instruksi 11 §6.

export interface PublicCategoryDto {
  id: string;
  name: string;
  slug: string;
}

/** `GET /categories/product-counts`: jumlah produk layak tayang per kategori published (0 bila kosong). */
export interface PublicCategoryProductCountDto {
  slug: string;
  productCount: number;
}

/** `GET /categories`: room type aktif beserta kategori published-nya (array kosong kalau tidak ada). */
export interface PublicRoomTypeDto {
  id: string;
  name: string;
  slug: string;
  categories: PublicCategoryDto[];
}

/** `GET /collections`: collection published. */
export interface PublicCollectionDto {
  id: string;
  name: string;
  slug: string;
  coverImage: string | null;
  /** Lama: heroImage (kolom banner). */
  heroImage: string | null;
  totalProducts: number;
  hasSoldOutProduct: boolean;
}

export interface PublicProductSummaryDto {
  id: string;
  slug: string;
  name: string;
  /** Base SKU produk (lama: `sku`). */
  sku: string;
  baseSku: string;
  category: PublicCategoryDto;
  image: string | null;
  imageAlt: string | null;
  /** Harga SEBELUM diskon varian termurah. */
  price: number;
  discountPercent: number;
  /** Harga yang dibayar (varian visible termurah). */
  priceAfterDiscount: number;
  /** Jumlah stok seluruh varian visible. */
  stock: number;
  inStock: boolean;
}

export interface PublicDimensionDto {
  width: number | null;
  depth: number | null;
  height: number | null;
  /** Dalam GRAM (kolom `weight_grams`); dimensi lain dalam cm. */
  weight: number | null;
  image: string | null;
}

export interface PublicVariantDto {
  id: string;
  sku: string;
  images: string[];
  color: { id: string; name: string; hexCode: string; swatch: string | null } | null;
  /** Harga sebelum diskon. */
  price: number;
  discountPercent: number;
  priceAfterDiscount: number;
  stock: number;
}

export interface PublicProductDetailDto {
  id: string;
  slug: string;
  name: string;
  /** Base SKU (lama: `sku`). */
  sku: string;
  description: string;
  category: PublicCategoryDto;
  materialAndCare: { materials: string | null; careInstructions: string[] };
  dimensions: { product: PublicDimensionDto; box: PublicDimensionDto };
  /** Showcase media (URL). */
  media: string[];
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
/** Baris daftar di menu Care Instructions (admin). */
export interface AdminCareInstructionDto extends CareInstructionDto, AuditDto {}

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

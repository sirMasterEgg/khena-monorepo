import type {
  AdminProductDetailDto,
  AdminProductListItemDto,
  AdminVariantDto,
  StockMovementDto,
} from "@khena/shared";
import type {
  ProductDetail,
  ProductListItem,
  VariantView,
} from "../../../../application/catalog/product-detail";
import type { FileStorage } from "../../../../application/ports/file-storage.port";
import type { StockMovement } from "../../../../domain/catalog/stock";
import type { MediaFile } from "../../../../domain/media/media";
import { toMediaFileDto } from "../media/media.mapper";

export function toAdminVariantDto(variant: VariantView): AdminVariantDto {
  return {
    id: variant.id,
    sku: variant.sku,
    color: variant.color,
    price: variant.price,
    compareAtPrice: variant.compareAtPrice,
    discountPercent: variant.discountPercent,
    capitalPrice: variant.capitalPrice,
    marketplacePrice: variant.marketplacePrice,
    visibility: variant.visibility,
    sortOrder: variant.sortOrder,
    stock: variant.stock,
    createdAt: variant.createdAt.toISOString(),
    createdBy: variant.createdBy,
    updatedAt: variant.updatedAt.toISOString(),
    updatedBy: variant.updatedBy,
  };
}

export function toAdminProductDetailDto(
  detail: ProductDetail,
  storage: FileStorage,
): AdminProductDetailDto {
  const { product } = detail;
  const mediaDto = (file: MediaFile | null) => (file ? toMediaFileDto(file, storage) : null);
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    baseSku: product.baseSku,
    description: product.description,
    materials: product.materials,
    status: product.status,
    category: product.category,
    weightGrams: product.weightGrams,
    depthCm: product.depthCm,
    widthCm: product.widthCm,
    heightCm: product.heightCm,
    minStockAlert: product.minStockAlert,
    boxDimension: {
      widthCm: product.boxWidthCm,
      depthCm: product.boxDepthCm,
      heightCm: product.boxHeightCm,
      weightGrams: product.boxWeightGrams,
      media: mediaDto(detail.boxDimensionMedia),
    },
    productDimensionMedia: mediaDto(detail.productDimensionMedia),
    media: detail.showcase.map((file) => toMediaFileDto(file, storage)),
    careInstructions: detail.careInstructions.map((care) => ({
      id: care.id,
      instruction: care.instruction,
      sortOrder: care.sortOrder,
    })),
    variants: detail.variants.map(toAdminVariantDto),
    images: detail.images,
    createdAt: product.createdAt.toISOString(),
    createdBy: product.createdBy,
    updatedAt: product.updatedAt.toISOString(),
    updatedBy: product.updatedBy,
  };
}

export function toAdminProductListItemDto(item: ProductListItem): AdminProductListItemDto {
  return {
    id: item.id,
    name: item.name,
    slug: item.slug,
    baseSku: item.baseSku,
    status: item.status,
    category: item.category,
    variantCount: item.variantCount,
    totalStock: item.totalStock,
    minPrice: item.minPrice,
    maxPrice: item.maxPrice,
    thumbnailUrl: item.thumbnailUrl,
    updatedAt: item.updatedAt.toISOString(),
    updatedBy: item.updatedBy,
  };
}

export function toStockMovementDto(movement: StockMovement): StockMovementDto {
  return {
    id: movement.id,
    variantId: movement.variantId,
    quantity: movement.quantity,
    reason: movement.reason,
    referenceId: movement.referenceId,
    note: movement.note,
    balanceAfter: movement.balanceAfter,
    createdAt: movement.createdAt.toISOString(),
    createdBy: movement.createdBy,
  };
}

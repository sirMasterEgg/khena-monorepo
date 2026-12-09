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
import type { StockMovement } from "../../../../domain/catalog/stock";

export function toAdminVariantDto(variant: VariantView): AdminVariantDto {
  return {
    id: variant.id,
    sku: variant.sku,
    color: variant.color,
    price: variant.price,
    compareAtPrice: variant.compareAtPrice,
    visibility: variant.visibility,
    sortOrder: variant.sortOrder,
    stock: variant.stock,
    createdAt: variant.createdAt.toISOString(),
    createdBy: variant.createdBy,
    updatedAt: variant.updatedAt.toISOString(),
    updatedBy: variant.updatedBy,
  };
}

export function toAdminProductDetailDto(detail: ProductDetail): AdminProductDetailDto {
  const { product } = detail;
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
    lengthCm: product.lengthCm,
    widthCm: product.widthCm,
    heightCm: product.heightCm,
    minStockAlert: product.minStockAlert,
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

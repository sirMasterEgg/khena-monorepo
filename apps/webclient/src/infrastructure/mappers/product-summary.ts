import type { PublicProductSummaryDto } from "@khena/shared";
import type { ProductSummary } from "../../domain/entities/product-summary";

export function toProductSummary(dto: PublicProductSummaryDto): ProductSummary {
  return {
    id: dto.id,
    name: dto.name,
    sku: dto.sku,
    image: dto.image ?? undefined,
    price: dto.price,
    discountPercent: dto.discountPercent,
    priceAfterDiscount: dto.priceAfterDiscount,
    stock: dto.stock,
  };
}

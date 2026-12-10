import type { PublicDimensionDto, PublicProductDetailDto } from "@khena/shared";
import type { ProductDetail, ProductDimensionSet } from "../../domain/entities/product-detail";

function toDimensionSet(raw: PublicDimensionDto): ProductDimensionSet | undefined {
  const set: ProductDimensionSet = {
    width: raw.width ?? undefined,
    depth: raw.depth ?? undefined,
    height: raw.height ?? undefined,
    weight: raw.weight ?? undefined,
    image: raw.image ?? undefined,
  };
  // Objek yang semua fieldnya kosong sama saja dengan tidak ada.
  return Object.values(set).some((value) => value !== undefined) ? set : undefined;
}

export function toProductDetail(dto: PublicProductDetailDto): ProductDetail {
  return {
    id: dto.id,
    name: dto.name,
    sku: dto.sku,
    description: dto.description || undefined,
    materials: dto.materialAndCare.materials ?? undefined,
    careInstructions: dto.materialAndCare.careInstructions,
    dimensions: {
      product: toDimensionSet(dto.dimensions.product),
      box: toDimensionSet(dto.dimensions.box),
    },
    media: dto.media,
    variants: dto.variants.map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      images: variant.images,
      colorName: variant.color?.name ?? undefined,
      colorHex: variant.color?.hexCode ?? undefined,
      colorSwatch: variant.color?.swatch ?? undefined,
      price: variant.price,
      discountPercent: variant.discountPercent,
      priceAfterDiscount: variant.priceAfterDiscount,
      stock: variant.stock,
    })),
  };
}

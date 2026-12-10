import type { PublicProductDetailDto, PublicProductSummaryDto } from "@khena/shared";
import type { FileStorage } from "../ports/file-storage.port";
import type {
  PublicDimensionRow,
  PublicProductDetailRow,
  PublicProductRow,
} from "../ports/public-catalog.query";

/**
 * Bentuk lama: `price` = harga SEBELUM diskon, `priceAfterDiscount` = harga yang dibayar.
 * Di monorepo `price` varian adalah harga bayar, dan `compare_at_price` (turunan dari diskon)
 * adalah harga sebelum diskon; tanpa diskon keduanya sama.
 */
export const priceBeforeDiscount = (price: number, compareAtPrice: number | null) =>
  compareAtPrice ?? price;

export function toPublicProductSummary(
  row: PublicProductRow,
  storage: FileStorage,
): PublicProductSummaryDto {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    sku: row.baseSku,
    baseSku: row.baseSku,
    category: row.category,
    image: row.imageKey ? storage.publicUrl(row.imageKey) : null,
    imageAlt: row.imageAlt,
    price: priceBeforeDiscount(row.price, row.compareAtPrice),
    discountPercent: row.discountPercent,
    priceAfterDiscount: row.price,
    stock: row.stock,
    inStock: row.inStock,
  };
}

export function toPublicProductDetail(
  row: PublicProductDetailRow,
  storage: FileStorage,
): PublicProductDetailDto {
  const url = (key: string) => storage.publicUrl(key);
  const dimension = (d: PublicDimensionRow) => ({
    width: d.width,
    depth: d.depth,
    height: d.height,
    weight: d.weight,
    image: d.imageKey ? url(d.imageKey) : null,
  });
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    sku: row.baseSku,
    description: row.description,
    category: row.category,
    materialAndCare: { materials: row.materials, careInstructions: row.careInstructions },
    dimensions: { product: dimension(row.productDimension), box: dimension(row.boxDimension) },
    media: row.showcaseKeys.map(url),
    variants: row.variants.map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      // Gambar umum produk dipakai kalau varian belum punya gambar sendiri.
      images: (() => {
        const own = row.images.filter((image) => image.variantId === variant.id);
        return (own.length > 0 ? own : row.images.filter((image) => image.variantId === null)).map(
          (image) => url(image.objectKey),
        );
      })(),
      color: variant.color
        ? {
            id: variant.color.id,
            name: variant.color.name,
            hexCode: variant.color.hexCode,
            swatch: variant.color.swatchKey ? url(variant.color.swatchKey) : null,
          }
        : null,
      price: priceBeforeDiscount(variant.price, variant.compareAtPrice),
      discountPercent: variant.discountPercent,
      priceAfterDiscount: variant.price,
      stock: variant.stock,
    })),
  };
}

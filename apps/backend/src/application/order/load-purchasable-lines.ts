import type { VariantRepository } from "../../domain/catalog/variant.repository";
import { BusinessRuleError } from "../../domain/shared/errors";

export interface PurchasableLine {
  variantId: string;
  productId: string;
  categoryId: string;
  sku: string;
  productName: string;
  colorName: string | null;
  unitPrice: number;
  capitalPrice: number;
  weightGrams: number;
  quantity: number;
}

/**
 * SKU → baris yang boleh dibeli (urutan sama dengan input). Dipakai quote ongkir dan checkout.
 * SKU yang tidak memenuhi syarat (hidden, produk draft, kategori terhapus, tidak ada) → 400.
 */
export async function loadPurchasableLines(
  variants: VariantRepository,
  items: readonly { sku: string; quantity: number }[],
): Promise<PurchasableLine[]> {
  const skus = items.map((item) => item.sku.trim().toUpperCase());
  const found = new Map((await variants.findPurchasableBySkus(skus)).map((v) => [v.sku, v]));
  return items.map((item, index) => {
    const variant = found.get(skus[index] ?? "");
    if (!variant) throw new BusinessRuleError(`product not available: ${item.sku}`);
    return {
      variantId: variant.variantId,
      productId: variant.productId,
      categoryId: variant.categoryId,
      sku: variant.sku,
      productName: variant.productName,
      colorName: variant.colorName,
      unitPrice: variant.price,
      capitalPrice: variant.capitalPrice,
      weightGrams: variant.weightGrams,
      quantity: item.quantity,
    };
  });
}

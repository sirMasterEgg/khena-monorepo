import type {
  OrderCatalogQuery,
  VariantSearchRow,
} from "../../src/application/ports/order-catalog.query";
import type { InMemoryCatalogStore } from "./in-memory-catalog-store";

/** Read model katalog untuk layar order di atas InMemoryCatalogStore. */
export class InMemoryOrderCatalogQuery implements OrderCatalogQuery {
  constructor(private readonly store: InMemoryCatalogStore) {}

  private imageKeyOf(variantId: string, productId: string): string | null {
    const images = this.store.images
      .filter(
        (i) =>
          i.deletedBy === null &&
          i.productId === productId &&
          (i.variantId === variantId || i.variantId === null),
      )
      .sort(
        (a, b) =>
          Number(a.variantId === null) - Number(b.variantId === null) || a.sortOrder - b.sortOrder,
      );
    return images[0]?.objectKey ?? null;
  }

  async searchVariants(search: string | undefined, limit: number): Promise<VariantSearchRow[]> {
    const term = search?.trim().toLowerCase();
    const rows: VariantSearchRow[] = [];
    for (const v of this.store.variants) {
      if (v.deletedBy !== null || v.visibility !== "visible") continue;
      const product = this.store.products.find((p) => p.id === v.productId);
      if (!product || product.deletedBy !== null || product.status !== "published") continue;
      if (term && !v.sku.toLowerCase().includes(term) && !product.name.toLowerCase().includes(term))
        continue;
      const color = v.colorId ? this.store.colors.find((c) => c.id === v.colorId) : undefined;
      rows.push({
        variantId: v.id,
        sku: v.sku,
        productName: product.name,
        colorName: color?.name ?? null,
        price: v.price,
        stock: this.store.movements
          .filter((m) => m.variantId === v.id)
          .reduce((sum, m) => sum + m.quantity, 0),
        imageKey: this.imageKeyOf(v.id, v.productId),
      });
    }
    return rows
      .sort((a, b) => a.productName.localeCompare(b.productName) || a.sku.localeCompare(b.sku))
      .slice(0, limit);
  }

  async weights(variantIds: string[]): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    for (const id of variantIds) {
      const variant = this.store.variants.find((v) => v.id === id);
      const product = variant && this.store.products.find((p) => p.id === variant.productId);
      if (product) map.set(id, product.boxWeightGrams ?? product.weightGrams);
    }
    return map;
  }

  async imageKeys(variantIds: string[]): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    for (const id of variantIds) {
      const variant = this.store.variants.find((v) => v.id === id);
      const key = variant ? this.imageKeyOf(id, variant.productId) : null;
      if (key) map.set(id, key);
    }
    return map;
  }
}

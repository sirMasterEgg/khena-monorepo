import type { StockActivitySource, StockReorderStatus } from "@khena/shared";
import type { StockQuery } from "../../src/application/ports/stock.query";
import { offsetOf, type PageQuery } from "../../src/domain/shared/pagination";
import type { InMemoryCatalogStore } from "./in-memory-catalog-store";

/** Read model stok di atas InMemoryCatalogStore (semantik sama dengan DrizzleStockQuery). */
export class InMemoryStockQuery implements StockQuery {
  constructor(private readonly store: InMemoryCatalogStore) {}

  private perVariant() {
    return this.store.variants
      .filter((v) => v.deletedBy === null)
      .flatMap((variant) => {
        const product = this.store.products.find(
          (p) => p.id === variant.productId && p.deletedBy === null,
        );
        if (!product) return [];
        const stock = this.store.movements
          .filter((m) => m.variantId === variant.id)
          .reduce((sum, m) => sum + m.quantity, 0);
        return [{ variant, product, stock }];
      });
  }

  async stats() {
    const rows = this.perVariant();
    const today = this.store.now().toISOString().slice(0, 10);
    return {
      totalSku: rows.length,
      totalInventory: rows.reduce((sum, r) => sum + r.stock, 0),
      totalOutOfStock: rows.filter((r) => r.stock <= 0).length,
      totalRunningLow: rows.filter((r) => r.stock > 0 && r.stock <= r.product.minStockAlert).length,
      totalUpdatesToday: this.store.movements.filter(
        (m) => m.createdAt.toISOString().slice(0, 10) === today,
      ).length,
      stockValue: rows.reduce(
        (sum, r) => sum + (r.stock > 0 ? r.stock * (r.variant.capitalPrice ?? 0) : 0),
        0,
      ),
    };
  }

  async listActivity(query: PageQuery & { source?: StockActivitySource }) {
    const all = this.store.movements
      .filter((m) =>
        query.source === "ADJUSTMENT"
          ? m.reason === "adjustment"
          : query.source === "SYSTEM"
            ? m.reason !== "adjustment"
            : true,
      )
      .flatMap((m) => {
        const variant = this.store.variants.find((v) => v.id === m.variantId);
        const product = this.store.products.find((p) => p.id === variant?.productId);
        if (!variant || !product) return [];
        return [
          {
            id: m.id,
            reason: m.reason,
            note: m.note,
            quantity: m.quantity,
            createdBy: m.createdBy,
            createdAt: m.createdAt,
            sku: variant.sku,
            productName: product.name,
          },
        ];
      })
      .reverse();
    return {
      items: all.slice(offsetOf(query), offsetOf(query) + query.limit),
      total: all.length,
      page: query.page,
      limit: query.limit,
    };
  }

  async listReorder(query: PageQuery & { status?: StockReorderStatus }) {
    const all = this.perVariant()
      .filter((r) =>
        query.status === "OUT_OF_STOCK"
          ? r.stock <= 0
          : query.status === "RUNNING_LOW"
            ? r.stock > 0 && r.stock <= r.product.minStockAlert
            : r.stock <= r.product.minStockAlert || r.stock <= 0,
      )
      .sort((a, b) => a.stock - b.stock || a.variant.sku.localeCompare(b.variant.sku))
      .map((r) => ({
        variantId: r.variant.id,
        sku: r.variant.sku,
        productName: r.product.name,
        imageKey: null,
        minAlert: r.product.minStockAlert,
        stock: r.stock,
        status: (r.stock <= 0 ? "OUT_OF_STOCK" : "RUNNING_LOW") as StockReorderStatus,
      }));
    return {
      items: all.slice(offsetOf(query), offsetOf(query) + query.limit),
      total: all.length,
      page: query.page,
      limit: query.limit,
    };
  }

  async findVariantStatusBySku(sku: string) {
    const row = this.perVariant().find((r) => r.variant.sku === sku);
    if (!row) return null;
    const color = this.store.colors.find((c) => c.id === row.variant.colorId);
    return {
      id: row.variant.id,
      sku: row.variant.sku,
      productName: row.product.name,
      colorName: color?.name ?? null,
      stock: row.stock,
    };
  }
}

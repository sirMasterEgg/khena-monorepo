import type { Variant, VariantWithColor } from "../../src/domain/catalog/variant";
import type {
  NewVariant,
  PurchasableVariant,
  VariantPatch,
  VariantRepository,
} from "../../src/domain/catalog/variant.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import type { InMemoryCatalogStore, StoredVariant } from "./in-memory-catalog-store";

export class InMemoryVariantRepository implements VariantRepository {
  /** Id yang sedang "dikunci" lewat lockForUpdate (untuk memeriksa urutan kunci di test). */
  readonly lockCalls: string[][] = [];

  constructor(private readonly store: InMemoryCatalogStore) {}

  private active(): StoredVariant[] {
    return this.store.variants.filter((v) => v.deletedBy === null);
  }

  private toVariant(row: StoredVariant): Variant {
    return {
      id: row.id,
      productId: row.productId,
      sku: row.sku,
      colorId: row.colorId,
      price: row.price,
      compareAtPrice: row.compareAtPrice,
      discountPercent: row.discountPercent ?? null,
      capitalPrice: row.capitalPrice ?? 0,
      marketplacePrice: row.marketplacePrice ?? null,
      visibility: row.visibility,
      sortOrder: row.sortOrder,
      createdAt: row.createdAt,
      createdBy: row.createdBy,
      updatedAt: row.updatedAt,
      updatedBy: row.updatedBy,
    };
  }

  private withColor(row: StoredVariant): VariantWithColor {
    const color = row.colorId ? this.store.colors.find((c) => c.id === row.colorId) : undefined;
    return {
      ...this.toVariant(row),
      color: color ? { id: color.id, name: color.name, hexCode: color.hexCode } : null,
    };
  }

  /** Helper test. */
  seed(data: Partial<StoredVariant> & { productId: string; sku: string }): StoredVariant {
    const at = this.store.now();
    const row: StoredVariant = {
      id: this.store.nextId(),
      colorId: null,
      price: 100_000,
      compareAtPrice: null,
      visibility: "visible",
      sortOrder: 0,
      createdAt: at,
      createdBy: "system",
      updatedAt: at,
      updatedBy: "system",
      deletedBy: null,
      ...data,
    };
    this.store.variants.push(row);
    return row;
  }

  async listByProduct(productId: string) {
    return this.active()
      .filter((v) => v.productId === productId)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.sku.localeCompare(b.sku))
      .map((v) => this.withColor(v));
  }

  async findById(id: string) {
    const row = this.active().find((v) => v.id === id);
    return row ? this.withColor(row) : null;
  }

  async findBySkus(skus: string[]) {
    return this.active()
      .filter((v) => skus.includes(v.sku))
      .map((v) => this.toVariant(v));
  }

  async findActiveByIds(ids: string[]) {
    return this.active()
      .filter(
        (v) =>
          ids.includes(v.id) &&
          this.store.products.some((p) => p.id === v.productId && p.deletedBy === null),
      )
      .map((v) => this.toVariant(v));
  }

  findPurchasableBySkus(skus: string[]): Promise<PurchasableVariant[]> {
    return this.findBySkusWith(skus, true);
  }

  findSellableBySkus(skus: string[]): Promise<PurchasableVariant[]> {
    return this.findBySkusWith(skus, false);
  }

  private async findBySkusWith(
    skus: string[],
    visibleOnly: boolean,
  ): Promise<PurchasableVariant[]> {
    return this.active()
      .filter((v) => skus.includes(v.sku) && (!visibleOnly || v.visibility === "visible"))
      .flatMap((v) => {
        const product = this.store.products.find((p) => p.id === v.productId);
        if (!product || product.deletedBy !== null) return [];
        if (visibleOnly && product.status !== "published") return [];
        const category = this.store.categories.find((c) => c.id === product.categoryId);
        if (!category || category.deletedBy !== null) return [];
        const color = v.colorId ? this.store.colors.find((c) => c.id === v.colorId) : undefined;
        return [
          {
            variantId: v.id,
            productId: product.id,
            categoryId: product.categoryId,
            sku: v.sku,
            productName: product.name,
            colorName: color?.name ?? null,
            price: v.price,
            capitalPrice: v.capitalPrice ?? 0,
            weightGrams: product.boxWeightGrams ?? product.weightGrams,
          },
        ];
      });
  }

  async createMany(data: NewVariant[], actor: Actor) {
    const by = actorToAuditString(actor);
    return data.map((item) => {
      const at = this.store.now();
      const row: StoredVariant = {
        ...item,
        createdAt: at,
        createdBy: by,
        updatedAt: at,
        updatedBy: by,
        deletedBy: null,
      };
      this.store.variants.push(row);
      return this.toVariant(row);
    });
  }

  async update(id: string, patch: VariantPatch, actor: Actor) {
    const row = this.active().find((v) => v.id === id);
    if (!row) throw new Error("variant not found");
    Object.assign(row, patch);
    row.updatedBy = actorToAuditString(actor);
    row.updatedAt = this.store.now();
    return this.toVariant(row);
  }

  async softDelete(id: string, actor: Actor) {
    const row = this.active().find((v) => v.id === id);
    if (!row) return;
    row.deletedBy = actorToAuditString(actor);
    row.updatedBy = row.deletedBy;
  }

  async softDeleteByProduct(productId: string, actor: Actor) {
    for (const row of this.active().filter((v) => v.productId === productId)) {
      row.deletedBy = actorToAuditString(actor);
      row.updatedBy = row.deletedBy;
    }
  }

  async lockForUpdate(ids: string[]) {
    this.lockCalls.push([...ids]);
    return this.active()
      .filter((v) => ids.includes(v.id))
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((v) => this.toVariant(v));
  }
}

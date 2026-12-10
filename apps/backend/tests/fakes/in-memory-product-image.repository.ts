import type { ProductImage } from "../../src/domain/catalog/product-image";
import type {
  NewProductImage,
  ProductImagePatch,
  ProductImageRepository,
} from "../../src/domain/catalog/product-image.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import type { InMemoryCatalogStore, StoredImage } from "./in-memory-catalog-store";

export class InMemoryProductImageRepository implements ProductImageRepository {
  constructor(private readonly store: InMemoryCatalogStore) {}

  /** Kalau diisi, `createMany` melempar error (untuk menguji rollback upload). */
  failOnCreate: Error | null = null;

  private active(): StoredImage[] {
    return this.store.images.filter((i) => i.deletedBy === null);
  }

  private toImage(row: StoredImage): ProductImage {
    return {
      id: row.id,
      productId: row.productId,
      variantId: row.variantId,
      mediaId: row.mediaId ?? null,
      objectKey: row.objectKey,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      altText: row.altText,
      sortOrder: row.sortOrder,
      createdAt: row.createdAt,
      createdBy: row.createdBy,
      updatedAt: row.updatedAt,
      updatedBy: row.updatedBy,
    };
  }

  /** Helper test. */
  seed(data: Partial<StoredImage> & { productId: string }): StoredImage {
    const at = this.store.now();
    const row: StoredImage = {
      id: this.store.nextId(),
      variantId: null,
      objectKey: `products/${data.productId}/${this.store.nextId()}.png`,
      mimeType: "image/png",
      sizeBytes: 100,
      altText: null,
      sortOrder: 0,
      createdAt: at,
      createdBy: "system",
      updatedAt: at,
      updatedBy: "system",
      deletedBy: null,
      ...data,
    };
    this.store.images.push(row);
    return row;
  }

  async listByProduct(productId: string) {
    return this.active()
      .filter((i) => i.productId === productId)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.getTime() - b.createdAt.getTime())
      .map((i) => this.toImage(i));
  }

  async findById(id: string) {
    const row = this.active().find((i) => i.id === id);
    return row ? this.toImage(row) : null;
  }

  async softDeleteMediaImages(productId: string, variantId: string | null, actor: Actor) {
    for (const row of this.active()) {
      if (row.productId === productId && row.variantId === variantId && row.mediaId) {
        row.deletedBy = actorToAuditString(actor);
      }
    }
  }

  async createMany(data: NewProductImage[], actor: Actor) {
    if (this.failOnCreate) throw this.failOnCreate;
    const by = actorToAuditString(actor);
    return data.map((item) => {
      const at = this.store.now();
      const row: StoredImage = {
        ...item,
        createdAt: at,
        createdBy: by,
        updatedAt: at,
        updatedBy: by,
        deletedBy: null,
      };
      this.store.images.push(row);
      return this.toImage(row);
    });
  }

  async update(id: string, patch: ProductImagePatch, actor: Actor) {
    const row = this.active().find((i) => i.id === id);
    if (!row) throw new Error("image not found");
    Object.assign(row, patch);
    row.updatedBy = actorToAuditString(actor);
    row.updatedAt = this.store.now();
    return this.toImage(row);
  }

  async softDelete(id: string, actor: Actor) {
    const row = this.active().find((i) => i.id === id);
    if (!row) return;
    row.deletedBy = actorToAuditString(actor);
    row.updatedBy = row.deletedBy;
  }

  async softDeleteByProduct(productId: string, actor: Actor) {
    for (const row of this.active().filter((i) => i.productId === productId)) {
      row.deletedBy = actorToAuditString(actor);
      row.updatedBy = row.deletedBy;
    }
  }

  async maxSortOrder(productId: string) {
    const orders = this.active()
      .filter((i) => i.productId === productId)
      .map((i) => i.sortOrder);
    return orders.length > 0 ? Math.max(...orders) : -1;
  }
}

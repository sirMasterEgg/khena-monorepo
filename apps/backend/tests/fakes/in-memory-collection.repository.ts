import type {
  Collection,
  CollectionItem,
  CollectionListItem,
  CollectionStats,
} from "../../src/domain/collection/collection";
import type {
  CollectionListQuery,
  CollectionRepository,
  NewCollection,
} from "../../src/domain/collection/collection.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { NotFoundError } from "../../src/domain/shared/errors";
import { offsetOf } from "../../src/domain/shared/pagination";
import type { InMemoryCatalogStore, StoredCollection } from "./in-memory-catalog-store";

export class InMemoryCollectionRepository implements CollectionRepository {
  constructor(private readonly store: InMemoryCatalogStore) {}

  private active() {
    return this.store.collections.filter((c) => c.deletedBy === null);
  }

  private view(row: StoredCollection): Collection {
    const { deletedBy: _deleted, ...rest } = row;
    return rest;
  }

  private liveItems(collectionId: string): CollectionItem[] {
    return this.store.collectionItems
      .filter((i) => i.collectionId === collectionId && i.deletedBy === null)
      .flatMap((i) => {
        const variant = this.store.variants.find((v) => v.id === i.variantId && !v.deletedBy);
        const product = variant
          ? this.store.products.find((p) => p.id === variant.productId && !p.deletedBy)
          : undefined;
        return variant && product
          ? [
              {
                variantId: variant.id,
                sku: variant.sku,
                productName: product.name,
                sortOrder: i.sortOrder,
              },
            ]
          : [];
      })
      .sort((a, b) => a.sortOrder - b.sortOrder || a.sku.localeCompare(b.sku));
  }

  async findById(id: string) {
    const row = this.active().find((c) => c.id === id);
    return row ? this.view(row) : null;
  }

  async findBySlug(slug: string) {
    const row = this.active().find((c) => c.slug === slug);
    return row ? this.view(row) : null;
  }

  async list(query: CollectionListQuery) {
    const search = query.search?.toLowerCase();
    const sort = query.sort ?? "createdAt";
    const dir = (query.order ?? "desc") === "asc" ? 1 : -1;
    const rows = this.active()
      .filter((c) => !query.status || c.status === query.status)
      .filter(
        (c) =>
          !search || c.name.toLowerCase().includes(search) || c.slug.toLowerCase().includes(search),
      )
      .sort((a, b) => {
        const cmp =
          sort === "createdAt"
            ? a.createdAt.getTime() - b.createdAt.getTime()
            : a[sort].localeCompare(b[sort]);
        return cmp * dir;
      });
    const items: CollectionListItem[] = rows
      .slice(offsetOf(query), offsetOf(query) + query.limit)
      .map((row) => ({ ...this.view(row), totalProducts: this.liveItems(row.id).length }));
    return { items, total: rows.length, page: query.page, limit: query.limit };
  }

  async create(data: NewCollection, actor: Actor) {
    const at = this.store.now();
    const by = actorToAuditString(actor);
    const row: StoredCollection = {
      ...data,
      createdAt: at,
      createdBy: by,
      updatedAt: at,
      updatedBy: by,
      deletedBy: null,
    };
    this.store.collections.push(row);
    return this.view(row);
  }

  async update(id: string, patch: Partial<Omit<NewCollection, "id">>, actor: Actor) {
    const row = this.active().find((c) => c.id === id);
    if (!row) throw new NotFoundError("collection not found");
    Object.assign(row, patch, {
      updatedAt: this.store.now(),
      updatedBy: actorToAuditString(actor),
    });
    return this.view(row);
  }

  async softDelete(id: string, actor: Actor) {
    const by = actorToAuditString(actor);
    for (const item of this.store.collectionItems) {
      if (item.collectionId === id && item.deletedBy === null) item.deletedBy = by;
    }
    const row = this.active().find((c) => c.id === id);
    if (row) row.deletedBy = by;
  }

  async listItems(collectionId: string) {
    return this.liveItems(collectionId);
  }

  async replaceItems(
    collectionId: string,
    variantIds: string[],
    newItemId: () => string,
    actor: Actor,
  ) {
    const by = actorToAuditString(actor);
    const at = this.store.now();
    const current = this.store.collectionItems.filter(
      (i) => i.collectionId === collectionId && i.deletedBy === null,
    );
    for (const item of current) {
      if (!variantIds.includes(item.variantId)) item.deletedBy = by;
    }
    for (const [index, variantId] of variantIds.entries()) {
      const existing = current.find((i) => i.variantId === variantId);
      if (existing) {
        existing.sortOrder = index;
        existing.updatedBy = by;
      } else {
        this.store.collectionItems.push({
          id: newItemId(),
          collectionId,
          variantId,
          sortOrder: index,
          createdAt: at,
          createdBy: by,
          updatedAt: at,
          updatedBy: by,
          deletedBy: null,
        });
      }
    }
  }

  async findActiveVariantIds(ids: string[]) {
    return ids.filter((id) => {
      const variant = this.store.variants.find((v) => v.id === id && !v.deletedBy);
      return variant && this.store.products.some((p) => p.id === variant.productId && !p.deletedBy);
    });
  }

  async stats(): Promise<CollectionStats> {
    const live = this.active();
    return {
      totalCollections: live.length,
      published: live.filter((c) => c.status === "published").length,
      draft: live.filter((c) => c.status === "draft").length,
      totalProductsInCollections: live.reduce((sum, c) => sum + this.liveItems(c.id).length, 0),
    };
  }
}

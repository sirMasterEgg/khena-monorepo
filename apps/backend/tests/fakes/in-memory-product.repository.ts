import type { Product, ProductWithCategory } from "../../src/domain/catalog/product";
import type {
  NewProduct,
  ProductListQuery,
  ProductListRow,
  ProductRepository,
  ProductStats,
} from "../../src/domain/catalog/product.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { offsetOf, type Paginated } from "../../src/domain/shared/pagination";
import type { InMemoryCatalogStore, StoredProduct } from "./in-memory-catalog-store";

export class InMemoryProductRepository implements ProductRepository {
  constructor(private readonly store: InMemoryCatalogStore) {}

  private active(): StoredProduct[] {
    return this.store.products.filter((p) => p.deletedBy === null);
  }

  private toProduct(row: StoredProduct): Product {
    return {
      id: row.id,
      categoryId: row.categoryId,
      name: row.name,
      slug: row.slug,
      baseSku: row.baseSku,
      description: row.description,
      materials: row.materials,
      status: row.status,
      weightGrams: row.weightGrams,
      depthCm: row.depthCm,
      widthCm: row.widthCm,
      heightCm: row.heightCm,
      productDimensionMediaId: row.productDimensionMediaId ?? null,
      boxWidthCm: row.boxWidthCm ?? null,
      boxDepthCm: row.boxDepthCm ?? null,
      boxHeightCm: row.boxHeightCm ?? null,
      boxWeightGrams: row.boxWeightGrams ?? null,
      boxDimensionMediaId: row.boxDimensionMediaId ?? null,
      minStockAlert: row.minStockAlert,
      createdAt: row.createdAt,
      createdBy: row.createdBy,
      updatedAt: row.updatedAt,
      updatedBy: row.updatedBy,
    };
  }

  /** Helper test. */
  seed(data: Partial<StoredProduct> & { categoryId: string; name: string }): StoredProduct {
    const at = this.store.now();
    const id = this.store.nextId();
    const row: StoredProduct = {
      id,
      slug: data.name.toLowerCase().replace(/\s+/g, "-"),
      baseSku: data.name.toUpperCase().replace(/\s+/g, "-"),
      description: "Deskripsi",
      materials: null,
      status: "draft",
      weightGrams: 1000,
      depthCm: null,
      widthCm: null,
      heightCm: null,
      minStockAlert: 0,
      createdAt: at,
      createdBy: "system",
      updatedAt: at,
      updatedBy: "system",
      deletedBy: null,
      ...data,
    };
    this.store.products.push(row);
    return row;
  }

  async findById(id: string): Promise<ProductWithCategory | null> {
    const row = this.active().find((p) => p.id === id);
    if (!row) return null;
    const category = this.store.categories.find((c) => c.id === row.categoryId);
    if (!category) throw new Error("category missing for product");
    return { ...this.toProduct(row), category: { id: category.id, name: category.name } };
  }

  async findBySlug(slug: string) {
    const row = this.active().find((p) => p.slug === slug);
    return row ? this.toProduct(row) : null;
  }

  async findByBaseSku(baseSku: string) {
    const row = this.active().find((p) => p.baseSku === baseSku);
    return row ? this.toProduct(row) : null;
  }

  private toListRow(row: StoredProduct): ProductListRow {
    const category = this.store.categories.find((c) => c.id === row.categoryId);
    const variants = this.store.variants.filter(
      (v) => v.productId === row.id && v.deletedBy === null,
    );
    const variantIds = new Set(variants.map((v) => v.id));
    const prices = variants.map((v) => v.price);
    const firstImage = this.store.images
      .filter((i) => i.productId === row.id && i.deletedBy === null)
      .sort(
        (a, b) => a.sortOrder - b.sortOrder || a.createdAt.getTime() - b.createdAt.getTime(),
      )[0];
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      baseSku: row.baseSku,
      status: row.status,
      category: { id: row.categoryId, name: category?.name ?? "" },
      variantCount: variants.length,
      totalStock: this.store.movements
        .filter((m) => variantIds.has(m.variantId))
        .reduce((sum, m) => sum + m.quantity, 0),
      minPrice: prices.length > 0 ? Math.min(...prices) : null,
      maxPrice: prices.length > 0 ? Math.max(...prices) : null,
      thumbnailKey: firstImage?.objectKey ?? null,
      updatedAt: row.updatedAt,
      updatedBy: row.updatedBy,
    };
  }

  async list(query: ProductListQuery): Promise<Paginated<ProductListRow>> {
    const search = query.search?.toLowerCase();
    const matching = this.active()
      .filter((p) => !query.categoryId || p.categoryId === query.categoryId)
      .filter((p) => !query.status || p.status === query.status)
      .filter(
        (p) =>
          !search ||
          p.name.toLowerCase().includes(search) ||
          p.slug.includes(search) ||
          p.baseSku.toLowerCase().includes(search),
      )
      .sort((a, b) => {
        const dir = (query.order ?? "desc") === "asc" ? 1 : -1;
        if (query.sort === "name") return a.name.localeCompare(b.name) * dir;
        if (query.sort === "status") return a.status.localeCompare(b.status) * dir;
        if (query.sort === "createdAt")
          return (a.createdAt.getTime() - b.createdAt.getTime()) * dir;
        return b.updatedAt.getTime() - a.updatedAt.getTime() || a.id.localeCompare(b.id);
      });
    return {
      items: matching
        .slice(offsetOf(query), offsetOf(query) + query.limit)
        .map((p) => this.toListRow(p)),
      total: matching.length,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(data: NewProduct, actor: Actor) {
    const by = actorToAuditString(actor);
    const at = this.store.now();
    const row: StoredProduct = {
      ...data,
      createdAt: at,
      createdBy: by,
      updatedAt: at,
      updatedBy: by,
      deletedBy: null,
    };
    this.store.products.push(row);
    return this.toProduct(row);
  }

  async update(id: string, patch: Partial<Omit<NewProduct, "id">>, actor: Actor) {
    const row = this.active().find((p) => p.id === id);
    if (!row) throw new Error("product not found");
    Object.assign(row, patch);
    row.updatedBy = actorToAuditString(actor);
    row.updatedAt = this.store.now();
    return this.toProduct(row);
  }

  async listAllActive(): Promise<ProductWithCategory[]> {
    const rows = [...this.active()].sort(
      (a, b) => a.name.localeCompare(b.name) || a.baseSku.localeCompare(b.baseSku),
    );
    return Promise.all(
      rows.map(async (row) => (await this.findById(row.id)) as ProductWithCategory),
    );
  }

  async stats(): Promise<ProductStats> {
    const rows = this.active().map((p) => this.toListRow(p));
    const count = (status: string) => rows.filter((r) => r.status === status).length;
    return {
      totalProducts: rows.length,
      totalInventory: rows.reduce((sum, r) => sum + r.totalStock, 0),
      totalOutOfStock: rows.filter((r) => r.totalStock <= 0).length,
      totalPublished: count("published"),
      totalDraft: count("draft"),
      totalScheduled: count("scheduled"),
      totalArchived: count("archived"),
    };
  }

  async listMediaIds(productId: string) {
    return this.store.productMedia
      .filter((m) => m.productId === productId && m.deletedBy === null)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((m) => m.mediaId);
  }

  async replaceMedia(productId: string, mediaIds: string[], newId: () => string, actor: Actor) {
    const by = actorToAuditString(actor);
    const current = this.store.productMedia.filter(
      (m) => m.productId === productId && m.deletedBy === null,
    );
    for (const row of current) if (!mediaIds.includes(row.mediaId)) row.deletedBy = by;
    for (const [index, mediaId] of mediaIds.entries()) {
      const existing = current.find((m) => m.mediaId === mediaId);
      if (existing) existing.sortOrder = index;
      else
        this.store.productMedia.push({
          id: newId(),
          productId,
          mediaId,
          sortOrder: index,
          deletedBy: null,
        });
    }
  }

  async listCareInstructionIds(productId: string) {
    return this.store.productCareInstructions
      .filter((c) => c.productId === productId && c.deletedBy === null)
      .map((c) => c.careInstructionId);
  }

  async replaceCareInstructions(
    productId: string,
    careInstructionIds: string[],
    newId: () => string,
    actor: Actor,
  ) {
    const by = actorToAuditString(actor);
    const current = this.store.productCareInstructions.filter(
      (c) => c.productId === productId && c.deletedBy === null,
    );
    for (const row of current)
      if (!careInstructionIds.includes(row.careInstructionId)) row.deletedBy = by;
    for (const careInstructionId of careInstructionIds) {
      if (!current.some((c) => c.careInstructionId === careInstructionId)) {
        this.store.productCareInstructions.push({
          id: newId(),
          productId,
          careInstructionId,
          deletedBy: null,
        });
      }
    }
  }

  async softDelete(id: string, actor: Actor) {
    const row = this.active().find((p) => p.id === id);
    if (!row) return;
    row.deletedBy = actorToAuditString(actor);
    row.updatedBy = row.deletedBy;
  }
}

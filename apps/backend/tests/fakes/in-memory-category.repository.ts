import type { Category, CategoryStats, CategoryWithCount } from "../../src/domain/catalog/category";
import type {
  CategoryListQuery,
  CategoryRepository,
  NewCategory,
} from "../../src/domain/catalog/category.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { offsetOf, type PageQuery, type Paginated } from "../../src/domain/shared/pagination";
import type { InMemoryCatalogStore, StoredCategory } from "./in-memory-catalog-store";

export class InMemoryCategoryRepository implements CategoryRepository {
  constructor(private readonly store: InMemoryCatalogStore) {}

  private active(): StoredCategory[] {
    return this.store.categories.filter((c) => c.deletedBy === null);
  }

  private toCategory(row: StoredCategory): Category {
    return {
      id: row.id,
      roomTypeId: row.roomTypeId,
      name: row.name,
      slug: row.slug,
      status: row.status,
      sortOrder: row.sortOrder,
      createdAt: row.createdAt,
      createdBy: row.createdBy,
      updatedAt: row.updatedAt,
      updatedBy: row.updatedBy,
    };
  }

  private withCount(row: StoredCategory): CategoryWithCount {
    const roomType = this.store.roomTypes.find((r) => r.id === row.roomTypeId);
    return {
      ...this.toCategory(row),
      roomType: { id: row.roomTypeId, name: roomType?.name ?? "General" },
      productCount: this.countSync(row.id),
    };
  }

  private countSync(id: string): number {
    return this.store.products.filter((p) => p.categoryId === id && p.deletedBy === null).length;
  }

  private sorted(rows: StoredCategory[]): StoredCategory[] {
    return [...rows].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }

  /** Helper test. */
  seed(data: Partial<StoredCategory> & { name: string }): StoredCategory {
    const at = this.store.now();
    const row: StoredCategory = {
      id: this.store.nextId(),
      roomTypeId: this.store.defaultRoomType().id,
      slug: data.name.toLowerCase().replace(/\s+/g, "-"),
      status: "published",
      sortOrder: 0,
      createdAt: at,
      createdBy: "system",
      updatedAt: at,
      updatedBy: "system",
      deletedBy: null,
      ...data,
    };
    this.store.categories.push(row);
    return row;
  }

  async findById(id: string) {
    const row = this.active().find((c) => c.id === id);
    return row ? this.withCount(row) : null;
  }

  async findBySlug(slug: string) {
    const row = this.active().find((c) => c.slug === slug);
    return row ? this.toCategory(row) : null;
  }

  async list(query: CategoryListQuery): Promise<Paginated<CategoryWithCount>> {
    const search = query.search?.toLowerCase();
    const matching = this.sorted(
      this.active()
        .filter((c) => !query.status || c.status === query.status)
        .filter((c) => !query.roomTypeId || c.roomTypeId === query.roomTypeId)
        .filter((c) => !search || c.name.toLowerCase().includes(search)),
    );
    return {
      items: matching
        .slice(offsetOf(query), offsetOf(query) + query.limit)
        .map((c) => this.withCount(c)),
      total: matching.length,
      page: query.page,
      limit: query.limit,
    };
  }

  async listPublished(query: PageQuery): Promise<Paginated<Category>> {
    const matching = this.sorted(this.active().filter((c) => c.status === "published"));
    return {
      items: matching
        .slice(offsetOf(query), offsetOf(query) + query.limit)
        .map((c) => this.toCategory(c)),
      total: matching.length,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(data: NewCategory, actor: Actor) {
    const by = actorToAuditString(actor);
    const at = this.store.now();
    const row: StoredCategory = {
      ...data,
      createdAt: at,
      createdBy: by,
      updatedAt: at,
      updatedBy: by,
      deletedBy: null,
    };
    this.store.categories.push(row);
    return this.toCategory(row);
  }

  async update(id: string, patch: Partial<Omit<NewCategory, "id">>, actor: Actor) {
    const row = this.active().find((c) => c.id === id);
    if (!row) throw new Error("category not found");
    Object.assign(row, patch);
    row.updatedBy = actorToAuditString(actor);
    row.updatedAt = this.store.now();
    return this.toCategory(row);
  }

  async softDelete(id: string, actor: Actor) {
    const row = this.active().find((c) => c.id === id);
    if (!row) return;
    row.deletedBy = actorToAuditString(actor);
    row.updatedBy = row.deletedBy;
  }

  async countActiveProducts(id: string) {
    return this.countSync(id);
  }

  async stats(): Promise<CategoryStats> {
    const rows = this.active();
    return {
      totalCategories: rows.length,
      publishedCategories: rows.filter((c) => c.status === "published").length,
      draftCategories: rows.filter((c) => c.status === "draft").length,
      roomGroups: new Set(rows.map((c) => c.roomTypeId)).size,
    };
  }
}

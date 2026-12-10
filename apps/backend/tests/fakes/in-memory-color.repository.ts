import type { Color } from "../../src/domain/catalog/color";
import type {
  ColorListQuery,
  ColorRepository,
  NewColor,
} from "../../src/domain/catalog/color.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { offsetOf, type Paginated } from "../../src/domain/shared/pagination";
import type { InMemoryCatalogStore, StoredColor } from "./in-memory-catalog-store";

export class InMemoryColorRepository implements ColorRepository {
  constructor(private readonly store: InMemoryCatalogStore) {}

  private active(): StoredColor[] {
    return this.store.colors.filter((c) => c.deletedBy === null);
  }

  private toColor(row: StoredColor): Color {
    return {
      id: row.id,
      name: row.name,
      hexCode: row.hexCode,
      finish: this.finishOf(row.finishId),
      swatchMediaId: row.swatchMediaId ?? null,
      notes: row.notes ?? null,
      createdAt: row.createdAt,
      createdBy: row.createdBy,
      updatedAt: row.updatedAt,
      updatedBy: row.updatedBy,
    };
  }

  private finishOf(id: string | null | undefined) {
    const finish = this.store.finishes.find((f) => f.id === id && f.deletedBy === null);
    return finish ? { id: finish.id, name: finish.name } : null;
  }

  /** Helper test. */
  seed(data: Partial<StoredColor> & { name: string }): StoredColor {
    const at = this.store.now();
    const row: StoredColor = {
      id: this.store.nextId(),
      hexCode: "#000000",
      createdAt: at,
      createdBy: "system",
      updatedAt: at,
      updatedBy: "system",
      deletedBy: null,
      ...data,
    };
    this.store.colors.push(row);
    return row;
  }

  async findById(id: string) {
    const row = this.active().find((c) => c.id === id);
    return row ? this.toColor(row) : null;
  }

  async findByName(name: string) {
    const row = this.active().find((c) => c.name.toLowerCase() === name.toLowerCase());
    return row ? this.toColor(row) : null;
  }

  async list(query: ColorListQuery): Promise<Paginated<Color>> {
    const search = query.search?.toLowerCase();
    const matching = this.active()
      .filter((c) => !search || c.name.toLowerCase().includes(search))
      .sort((a, b) => a.name.localeCompare(b.name));
    return {
      items: matching
        .slice(offsetOf(query), offsetOf(query) + query.limit)
        .map((c) => this.toColor(c)),
      total: matching.length,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(data: NewColor, actor: Actor) {
    const by = actorToAuditString(actor);
    const at = this.store.now();
    const row: StoredColor = {
      ...data,
      createdAt: at,
      createdBy: by,
      updatedAt: at,
      updatedBy: by,
      deletedBy: null,
    };
    this.store.colors.push(row);
    return this.toColor(row);
  }

  async update(id: string, patch: Partial<Omit<NewColor, "id">>, actor: Actor) {
    const row = this.active().find((c) => c.id === id);
    if (!row) throw new Error("color not found");
    Object.assign(row, patch);
    row.updatedBy = actorToAuditString(actor);
    row.updatedAt = this.store.now();
    return this.toColor(row);
  }

  async softDelete(id: string, actor: Actor) {
    const row = this.active().find((c) => c.id === id);
    if (!row) return;
    row.deletedBy = actorToAuditString(actor);
    row.updatedBy = row.deletedBy;
  }

  async countActiveVariants(id: string) {
    return this.store.variants.filter((v) => v.colorId === id && v.deletedBy === null).length;
  }
}

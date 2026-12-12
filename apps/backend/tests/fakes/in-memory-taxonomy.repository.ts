import type {
  CareInstruction,
  CareInstructionRecord,
  CareInstructionRepository,
} from "../../src/domain/catalog/care-instruction";
import type { Finish } from "../../src/domain/catalog/finish";
import type { FinishRepository } from "../../src/domain/catalog/finish.repository";
import type { RoomType, RoomTypeWithCount } from "../../src/domain/catalog/room-type";
import type {
  NewRoomType,
  RoomTypeRepository,
} from "../../src/domain/catalog/room-type.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { NotFoundError } from "../../src/domain/shared/errors";
import { offsetOf, type PageQuery, type Paginated } from "../../src/domain/shared/pagination";
import type { InMemoryCatalogStore, StoredFinish, StoredRoomType } from "./in-memory-catalog-store";

function page<T>(rows: T[], query: PageQuery): Paginated<T> {
  return {
    items: rows.slice(offsetOf(query), offsetOf(query) + query.limit),
    total: rows.length,
    page: query.page,
    limit: query.limit,
  };
}

export class InMemoryRoomTypeRepository implements RoomTypeRepository {
  constructor(private readonly store: InMemoryCatalogStore) {}

  private active() {
    return this.store.roomTypes.filter((r) => r.deletedBy === null);
  }

  private view(row: StoredRoomType): RoomTypeWithCount {
    const { deletedBy: _deleted, ...rest } = row;
    return {
      ...rest,
      categoryCount: this.store.categories.filter(
        (c) => c.roomTypeId === row.id && c.deletedBy === null,
      ).length,
    };
  }

  async findById(id: string) {
    const row = this.active().find((r) => r.id === id);
    return row ? this.view(row) : null;
  }

  async findBySlug(slug: string): Promise<RoomType | null> {
    const row = this.active().find((r) => r.slug === slug);
    return row ? this.view(row) : null;
  }

  async list(query: PageQuery & { search?: string }) {
    const search = query.search?.toLowerCase();
    const rows = this.active()
      .filter((r) => !search || r.name.toLowerCase().includes(search))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    return page(
      rows.map((r) => this.view(r)),
      query,
    );
  }

  async create(data: NewRoomType, actor: Actor) {
    const by = actorToAuditString(actor);
    const at = this.store.now();
    const row: StoredRoomType = {
      ...data,
      createdAt: at,
      createdBy: by,
      updatedAt: at,
      updatedBy: by,
      deletedBy: null,
    };
    this.store.roomTypes.push(row);
    return this.view(row);
  }

  async update(id: string, patch: Partial<Omit<NewRoomType, "id">>, actor: Actor) {
    const row = this.active().find((r) => r.id === id);
    if (!row) throw new NotFoundError("room type not found");
    Object.assign(row, patch, {
      updatedBy: actorToAuditString(actor),
      updatedAt: this.store.now(),
    });
    return this.view(row);
  }

  async softDelete(id: string, actor: Actor) {
    const row = this.active().find((r) => r.id === id);
    if (row) row.deletedBy = actorToAuditString(actor);
  }
}

export class InMemoryFinishRepository implements FinishRepository {
  constructor(private readonly store: InMemoryCatalogStore) {}

  private active() {
    return this.store.finishes.filter((f) => f.deletedBy === null);
  }

  private view(row: StoredFinish): Finish {
    const { deletedBy: _deleted, ...rest } = row;
    return rest;
  }

  async findById(id: string) {
    const row = this.active().find((f) => f.id === id);
    return row ? this.view(row) : null;
  }

  async findByName(name: string) {
    const row = this.active().find((f) => f.name.toLowerCase() === name.toLowerCase());
    return row ? this.view(row) : null;
  }

  async list(query: PageQuery) {
    const rows = this.active().sort((a, b) => a.name.localeCompare(b.name));
    return page(
      rows.map((r) => this.view(r)),
      query,
    );
  }

  async create(data: { id: string; name: string }, actor: Actor) {
    const by = actorToAuditString(actor);
    const at = this.store.now();
    const row: StoredFinish = {
      ...data,
      createdAt: at,
      createdBy: by,
      updatedAt: at,
      updatedBy: by,
      deletedBy: null,
    };
    this.store.finishes.push(row);
    return this.view(row);
  }

  async softDelete(id: string, actor: Actor) {
    const row = this.active().find((f) => f.id === id);
    if (row) row.deletedBy = actorToAuditString(actor);
  }

  async countActiveColors(id: string) {
    return this.store.colors.filter((c) => c.finishId === id && c.deletedBy === null).length;
  }
}

export class InMemoryCareInstructionRepository implements CareInstructionRepository {
  constructor(private readonly store: InMemoryCatalogStore) {}

  private active() {
    return this.store.careInstructions.filter((c) => !c.deletedBy);
  }

  private view(row: InMemoryCatalogStore["careInstructions"][number]): CareInstructionRecord {
    return {
      id: row.id,
      instruction: row.instruction,
      sortOrder: row.sortOrder,
      createdAt: row.createdAt ?? new Date(0),
      createdBy: row.createdBy ?? "system",
      updatedAt: row.updatedAt ?? new Date(0),
      updatedBy: row.updatedBy ?? "system",
    };
  }

  async listAll() {
    return this.active()
      .sort((a, b) => a.sortOrder - b.sortOrder || a.instruction.localeCompare(b.instruction))
      .map((c) => this.view(c));
  }

  async findById(id: string) {
    const row = this.active().find((c) => c.id === id);
    return row ? this.view(row) : null;
  }

  async findByText(instruction: string) {
    const needle = instruction.toLowerCase();
    const row = this.active().find((c) => c.instruction.toLowerCase() === needle);
    return row ? this.view(row) : null;
  }

  async create(data: CareInstruction, actor: Actor) {
    const by = actorToAuditString(actor);
    const now = new Date();
    const row = { ...data, createdAt: now, createdBy: by, updatedAt: now, updatedBy: by };
    this.store.careInstructions.push(row);
    return this.view(row);
  }

  async update(id: string, patch: { instruction?: string; sortOrder?: number }, actor: Actor) {
    const row = this.active().find((c) => c.id === id);
    if (!row) throw new Error("care instruction not found");
    Object.assign(row, patch, { updatedAt: new Date(), updatedBy: actorToAuditString(actor) });
    return this.view(row);
  }

  async softDelete(id: string, actor: Actor) {
    const row = this.active().find((c) => c.id === id);
    if (row) row.deletedBy = actorToAuditString(actor);
  }

  async countProductsUsing(id: string) {
    return this.store.productCareInstructions.filter(
      (link) =>
        link.careInstructionId === id &&
        !link.deletedBy &&
        this.store.products.some((p) => p.id === link.productId && !p.deletedBy),
    ).length;
  }
}

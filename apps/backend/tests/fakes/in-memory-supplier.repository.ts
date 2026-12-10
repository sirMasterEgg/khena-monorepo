import type { Supplier } from "../../src/domain/purchasing/supplier";
import type {
  NewSupplier,
  SupplierPatch,
  SupplierRepository,
} from "../../src/domain/purchasing/supplier.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { NotFoundError } from "../../src/domain/shared/errors";
import { offsetOf, type PageQuery, type Paginated } from "../../src/domain/shared/pagination";

export interface StoredSupplier extends Supplier {
  deletedBy: string | null;
}

export class InMemorySupplierRepository implements SupplierRepository {
  readonly rows: StoredSupplier[] = [];
  private tick = Date.parse("2026-12-01T00:00:00.000Z");

  private now() {
    this.tick += 1;
    return new Date(this.tick);
  }

  private active() {
    return this.rows.filter((r) => r.deletedBy === null);
  }

  private view(row: StoredSupplier): Supplier {
    const { deletedBy: _deleted, ...rest } = row;
    return rest;
  }

  /** Helper test: supplier tanpa melewati use case. */
  seed(data: Partial<NewSupplier> & { name: string }): Supplier {
    const at = this.now();
    const row: StoredSupplier = {
      id: `sup-${this.rows.length + 1}`,
      contactPerson: null,
      phone: null,
      email: null,
      note: null,
      createdAt: at,
      createdBy: "system",
      updatedAt: at,
      updatedBy: "system",
      deletedBy: null,
      ...data,
    };
    this.rows.push(row);
    return this.view(row);
  }

  async findById(id: string) {
    const row = this.active().find((r) => r.id === id);
    return row ? this.view(row) : null;
  }

  async findByName(name: string) {
    const row = this.active().find((r) => r.name.toLowerCase() === name.toLowerCase());
    return row ? this.view(row) : null;
  }

  async list(query: PageQuery & { search?: string }): Promise<Paginated<Supplier>> {
    const search = query.search?.toLowerCase();
    const all = this.active()
      .filter(
        (r) =>
          !search ||
          [r.name, r.contactPerson, r.email, r.phone].some((v) =>
            v?.toLowerCase().includes(search),
          ),
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((r) => this.view(r));
    return {
      items: all.slice(offsetOf(query), offsetOf(query) + query.limit),
      total: all.length,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(data: NewSupplier, actor: Actor) {
    const by = actorToAuditString(actor);
    const at = this.now();
    const row: StoredSupplier = {
      ...data,
      createdAt: at,
      createdBy: by,
      updatedAt: at,
      updatedBy: by,
      deletedBy: null,
    };
    this.rows.push(row);
    return this.view(row);
  }

  async update(id: string, patch: SupplierPatch, actor: Actor) {
    const row = this.active().find((r) => r.id === id);
    if (!row) throw new NotFoundError("supplier not found");
    Object.assign(row, patch, { updatedAt: this.now(), updatedBy: actorToAuditString(actor) });
    return this.view(row);
  }

  async softDelete(id: string, actor: Actor) {
    const row = this.active().find((r) => r.id === id);
    if (row) row.deletedBy = actorToAuditString(actor);
  }

  async countActive() {
    return this.active().length;
  }
}

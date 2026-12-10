import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import type { Supplier } from "../../../domain/purchasing/supplier";
import type {
  NewSupplier,
  SupplierPatch,
  SupplierRepository,
} from "../../../domain/purchasing/supplier.repository";
import type { Actor } from "../../../domain/shared/actor";
import { offsetOf, type PageQuery, type Paginated } from "../../../domain/shared/pagination";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, escapeLike, notDeleted } from "../query-helpers";
import { suppliers } from "../schema";

function toSupplier(row: typeof suppliers.$inferSelect): Supplier {
  return {
    id: row.id,
    name: row.name,
    contactPerson: row.contactPerson,
    phone: row.phone,
    email: row.email,
    note: row.note,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
}

export class DrizzleSupplierRepository implements SupplierRepository {
  constructor(private readonly db: DbExecutor) {}

  async findById(id: string) {
    const [row] = await this.db
      .select()
      .from(suppliers)
      .where(and(eq(suppliers.id, id), notDeleted(suppliers)))
      .limit(1);
    return row ? toSupplier(row) : null;
  }

  async findByName(name: string) {
    const [row] = await this.db
      .select()
      .from(suppliers)
      .where(and(sql`lower(${suppliers.name}) = lower(${name})`, notDeleted(suppliers)))
      .limit(1);
    return row ? toSupplier(row) : null;
  }

  async list(query: PageQuery & { search?: string }): Promise<Paginated<Supplier>> {
    const pattern = query.search ? `%${escapeLike(query.search)}%` : null;
    const where = and(
      notDeleted(suppliers),
      pattern
        ? or(
            ilike(suppliers.name, pattern),
            ilike(suppliers.contactPerson, pattern),
            ilike(suppliers.email, pattern),
            ilike(suppliers.phone, pattern),
          )
        : undefined,
    );
    const [rows, [counted]] = await Promise.all([
      this.db
        .select()
        .from(suppliers)
        .where(where)
        .orderBy(desc(suppliers.createdAt), desc(suppliers.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(suppliers).where(where),
    ]);
    return {
      items: rows.map(toSupplier),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(data: NewSupplier, actor: Actor) {
    const [row] = await this.db
      .insert(suppliers)
      .values({ ...data, ...auditInsert(actor) })
      .returning();
    if (!row) throw new Error("insert supplier returned no row");
    return toSupplier(row);
  }

  async update(id: string, patch: SupplierPatch, actor: Actor) {
    const [row] = await this.db
      .update(suppliers)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(suppliers.id, id), notDeleted(suppliers)))
      .returning();
    if (!row) throw new Error("update supplier returned no row");
    return toSupplier(row);
  }

  async softDelete(id: string, actor: Actor) {
    await this.db
      .update(suppliers)
      .set(auditDelete(actor))
      .where(and(eq(suppliers.id, id), notDeleted(suppliers)));
  }

  async countActive() {
    const [row] = await this.db
      .select({ total: countAll })
      .from(suppliers)
      .where(notDeleted(suppliers));
    return row?.total ?? 0;
  }
}

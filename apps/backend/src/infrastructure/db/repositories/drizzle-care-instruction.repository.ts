import { and, asc, eq, sql } from "drizzle-orm";
import type {
  CareInstruction,
  CareInstructionRecord,
  CareInstructionRepository,
} from "../../../domain/catalog/care-instruction";
import type { Actor } from "../../../domain/shared/actor";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, notDeleted } from "../query-helpers";
import { careInstructions, productCareInstructions, products } from "../schema";

function toRecord(row: typeof careInstructions.$inferSelect): CareInstructionRecord {
  return {
    id: row.id,
    instruction: row.instruction,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
}

export class DrizzleCareInstructionRepository implements CareInstructionRepository {
  constructor(private readonly db: DbExecutor) {}

  async listAll() {
    const rows = await this.db
      .select()
      .from(careInstructions)
      .where(notDeleted(careInstructions))
      .orderBy(asc(careInstructions.sortOrder), asc(careInstructions.instruction));
    return rows.map(toRecord);
  }

  async findById(id: string) {
    const [row] = await this.db
      .select()
      .from(careInstructions)
      .where(and(eq(careInstructions.id, id), notDeleted(careInstructions)))
      .limit(1);
    return row ? toRecord(row) : null;
  }

  async findByText(instruction: string) {
    const [row] = await this.db
      .select()
      .from(careInstructions)
      .where(
        and(
          sql`lower(${careInstructions.instruction}) = lower(${instruction})`,
          notDeleted(careInstructions),
        ),
      )
      .limit(1);
    return row ? toRecord(row) : null;
  }

  async create(data: CareInstruction, actor: Actor) {
    const [row] = await this.db
      .insert(careInstructions)
      .values({ ...data, ...auditInsert(actor) })
      .returning();
    if (!row) throw new Error("insert care instruction returned no row");
    return toRecord(row);
  }

  async update(id: string, patch: { instruction?: string; sortOrder?: number }, actor: Actor) {
    const [row] = await this.db
      .update(careInstructions)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(careInstructions.id, id), notDeleted(careInstructions)))
      .returning();
    if (!row) throw new Error("update care instruction returned no row");
    return toRecord(row);
  }

  async softDelete(id: string, actor: Actor) {
    await this.db
      .update(careInstructions)
      .set(auditDelete(actor))
      .where(and(eq(careInstructions.id, id), notDeleted(careInstructions)));
  }

  async countProductsUsing(id: string) {
    const [row] = await this.db
      .select({ total: countAll })
      .from(productCareInstructions)
      .innerJoin(products, eq(products.id, productCareInstructions.productId))
      .where(
        and(
          eq(productCareInstructions.careInstructionId, id),
          notDeleted(productCareInstructions),
          notDeleted(products),
        ),
      );
    return row?.total ?? 0;
  }
}

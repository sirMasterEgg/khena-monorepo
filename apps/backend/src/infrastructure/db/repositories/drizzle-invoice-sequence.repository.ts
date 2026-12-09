import { sql } from "drizzle-orm";
import type { InvoiceSequenceRepository } from "../../../domain/order/order.repository";
import type { Actor } from "../../../domain/shared/actor";
import { auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { invoiceSequences } from "../schema";

export class DrizzleInvoiceSequenceRepository implements InvoiceSequenceRepository {
  constructor(private readonly db: DbExecutor) {}

  /**
   * Upsert atomik: baris dibuat dengan nomor 1, atau nomornya dinaikkan 1 oleh Postgres sendiri
   * (bukan baca-lalu-tulis), sehingga pemanggilan bersamaan tidak pernah menghasilkan nomor ganda.
   */
  async next(prefix: string, period: string, actor: Actor): Promise<number> {
    const [row] = await this.db
      .insert(invoiceSequences)
      .values({ id: Bun.randomUUIDv7(), prefix, period, lastNumber: 1, ...auditInsert(actor) })
      .onConflictDoUpdate({
        target: [invoiceSequences.prefix, invoiceSequences.period],
        targetWhere: sql`${invoiceSequences.deletedAt} is null`,
        set: { lastNumber: sql`${invoiceSequences.lastNumber} + 1`, ...auditUpdate(actor) },
      })
      .returning({ lastNumber: invoiceSequences.lastNumber });
    if (!row) throw new Error("invoice sequence returned no row");
    return row.lastNumber;
  }
}

import { asc, eq, inArray, sql } from "drizzle-orm";
import type { StockMovement } from "../../../domain/catalog/stock";
import type { NewStockMovement, StockRepository } from "../../../domain/catalog/stock.repository";
import type { Actor } from "../../../domain/shared/actor";
import { offsetOf, type PageQuery, type Paginated } from "../../../domain/shared/pagination";
import { auditInsert } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll } from "../query-helpers";
import { products, productVariants, stockMovements } from "../schema";

/** Repository ledger: sengaja HANYA append dan baca (tidak ada update/delete). */
export class DrizzleStockRepository implements StockRepository {
  constructor(private readonly db: DbExecutor) {}

  async append(entries: NewStockMovement[], actor: Actor) {
    if (entries.length === 0) return;
    const audit = auditInsert(actor);
    await this.db.insert(stockMovements).values(
      entries.map((entry) => ({
        ...entry,
        // Tanpa unitCost eksplisit: snapshot harga modal varian pada saat insert.
        unitCost:
          entry.unitCost === undefined
            ? sql<number>`(select ${productVariants.capitalPrice} from ${productVariants} where ${productVariants.id} = ${entry.variantId})`
            : entry.unitCost,
        ...audit,
      })),
    );
  }

  async balances(variantIds: string[]) {
    const result = new Map<string, number>(variantIds.map((id) => [id, 0]));
    if (variantIds.length === 0) return result;
    const rows = await this.db
      .select({
        variantId: stockMovements.variantId,
        balance: sql<number>`cast(coalesce(sum(${stockMovements.quantity}), 0) as integer)`,
      })
      .from(stockMovements)
      .where(inArray(stockMovements.variantId, variantIds))
      .groupBy(stockMovements.variantId);
    for (const row of rows) result.set(row.variantId, row.balance);
    return result;
  }

  async alertInfo(variantIds: string[]) {
    if (variantIds.length === 0) return new Map();
    // Sengaja tanpa filter deleted_at (lihat interface).
    const rows = await this.db
      .select({
        variantId: productVariants.id,
        sku: productVariants.sku,
        productName: products.name,
        minStockAlert: products.minStockAlert,
      })
      .from(productVariants)
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(inArray(productVariants.id, variantIds));
    return new Map(rows.map(({ variantId, ...info }) => [variantId, info]));
  }

  async listByVariant(variantId: string, query: PageQuery): Promise<Paginated<StockMovement>> {
    // Window function dihitung atas SELURUH riwayat varian, baru dipotong halaman, supaya
    // `balanceAfter` benar walau bukan halaman pertama.
    const ledger = this.db
      .select({
        id: stockMovements.id,
        variantId: stockMovements.variantId,
        quantity: stockMovements.quantity,
        reason: stockMovements.reason,
        referenceId: stockMovements.referenceId,
        note: stockMovements.note,
        createdAt: stockMovements.createdAt,
        createdBy: stockMovements.createdBy,
        balanceAfter:
          sql<number>`cast(sum(${stockMovements.quantity}) over (order by ${stockMovements.createdAt}, ${stockMovements.id}) as integer)`.as(
            "balance_after",
          ),
      })
      .from(stockMovements)
      .where(eq(stockMovements.variantId, variantId))
      .as("ledger");

    const [rows, [counted]] = await Promise.all([
      this.db
        .select()
        .from(ledger)
        .orderBy(asc(ledger.createdAt), asc(ledger.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db
        .select({ total: countAll })
        .from(stockMovements)
        .where(eq(stockMovements.variantId, variantId)),
    ]);
    return { items: rows, total: counted?.total ?? 0, page: query.page, limit: query.limit };
  }
}

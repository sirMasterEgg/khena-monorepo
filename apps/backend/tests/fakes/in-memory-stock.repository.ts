import type { StockMovement } from "../../src/domain/catalog/stock";
import type { NewStockMovement, StockRepository } from "../../src/domain/catalog/stock.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { offsetOf, type PageQuery, type Paginated } from "../../src/domain/shared/pagination";
import type { InMemoryCatalogStore } from "./in-memory-catalog-store";

/** Ledger append-only: sengaja tanpa method update/delete, sama dengan implementasi aslinya. */
export class InMemoryStockRepository implements StockRepository {
  constructor(private readonly store: InMemoryCatalogStore) {}

  /** Helper test: stok awal tanpa melewati use case. */
  seed(variantId: string, quantity: number, reason: "initial" | "adjustment" = "initial") {
    this.store.movements.push({
      id: this.store.nextId(),
      variantId,
      quantity,
      reason,
      referenceId: null,
      note: null,
      createdAt: this.store.now(),
      createdBy: "system",
    });
  }

  async append(entries: NewStockMovement[], actor: Actor) {
    const by = actorToAuditString(actor);
    for (const entry of entries) {
      this.store.movements.push({ ...entry, createdAt: this.store.now(), createdBy: by });
    }
  }

  async balances(variantIds: string[]) {
    const result = new Map<string, number>(variantIds.map((id) => [id, 0]));
    for (const movement of this.store.movements) {
      if (result.has(movement.variantId)) {
        result.set(movement.variantId, (result.get(movement.variantId) ?? 0) + movement.quantity);
      }
    }
    return result;
  }

  async listByVariant(variantId: string, query: PageQuery): Promise<Paginated<StockMovement>> {
    let running = 0;
    const all = this.store.movements
      .filter((m) => m.variantId === variantId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((m) => {
        running += m.quantity;
        return { ...m, balanceAfter: running };
      });
    return {
      items: all.slice(offsetOf(query), offsetOf(query) + query.limit),
      total: all.length,
      page: query.page,
      limit: query.limit,
    };
  }
}

import type {
  StockActivitySource,
  StockReorderItemDto,
  StockReorderStatus,
  StockStatsDto,
  StockVariantStatusDto,
} from "@khena/shared";
import { NotFoundError } from "../../domain/shared/errors";
import type { PageQuery, Paginated } from "../../domain/shared/pagination";
import { type ActorNameDeps, resolveActorNames } from "../access/resolve-actor-names";
import type { FileStorage } from "../ports/file-storage.port";
import type { StockActivityRow, StockQuery } from "../ports/stock.query";
import type { UseCase } from "../shared/use-case";

export class StockStatsUseCase implements UseCase<undefined, StockStatsDto> {
  readonly name = "catalog.stock.stats";
  constructor(private readonly deps: { stockQuery: StockQuery }) {}
  execute() {
    return this.deps.stockQuery.stats();
  }
}

/** Baris aktivitas plus nama pelaku untuk ditampilkan. */
export type StockActivityView = StockActivityRow & { createdByName: string };

export class ListStockActivityUseCase
  implements UseCase<PageQuery & { source?: StockActivitySource }, Paginated<StockActivityView>>
{
  readonly name = "catalog.stock.activity";
  constructor(private readonly deps: { stockQuery: StockQuery } & ActorNameDeps) {}

  async execute(input: PageQuery & { source?: StockActivitySource }) {
    const result = await this.deps.stockQuery.listActivity(input);
    const names = await resolveActorNames(
      this.deps,
      result.items.map((row) => row.createdBy),
    );
    return {
      ...result,
      items: result.items.map((row) => ({
        ...row,
        createdByName: names.get(row.createdBy) ?? row.createdBy,
      })),
    };
  }
}

export class ListStockReorderUseCase
  implements UseCase<PageQuery & { status?: StockReorderStatus }, Paginated<StockReorderItemDto>>
{
  readonly name = "catalog.stock.reorder_list";
  constructor(private readonly deps: { stockQuery: StockQuery; storage: FileStorage }) {}

  async execute(input: PageQuery & { status?: StockReorderStatus }) {
    const result = await this.deps.stockQuery.listReorder(input);
    return {
      ...result,
      items: result.items.map(
        (row): StockReorderItemDto => ({
          id: row.variantId,
          name: row.productName,
          sku: row.sku,
          imageUrl: row.imageKey ? this.deps.storage.publicUrl(row.imageKey) : null,
          inStock: row.stock,
          reorderAt: row.minAlert,
          status: row.status,
        }),
      ),
    };
  }
}

export class GetStockSkuStatusUseCase implements UseCase<{ sku: string }, StockVariantStatusDto> {
  readonly name = "catalog.stock.sku_status";
  constructor(private readonly deps: { stockQuery: StockQuery }) {}

  async execute(input: { sku: string }): Promise<StockVariantStatusDto> {
    const row = await this.deps.stockQuery.findVariantStatusBySku(input.sku);
    if (!row) throw new NotFoundError("product variant not found");
    return {
      id: row.id,
      sku: row.sku,
      name: row.colorName ? `${row.productName} - ${row.colorName}` : row.productName,
      inStock: row.stock,
    };
  }
}

import type { StockMovement } from "../../domain/catalog/stock";
import type { StockRepository } from "../../domain/catalog/stock.repository";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import { NotFoundError } from "../../domain/shared/errors";
import type { PageQuery, Paginated } from "../../domain/shared/pagination";
import type { UseCase } from "../shared/use-case";

export interface ListStockMovementsInput extends PageQuery {
  variantId: string;
}

export class ListStockMovementsUseCase
  implements UseCase<ListStockMovementsInput, Paginated<StockMovement>>
{
  readonly name = "catalog.stock.list_movements";

  constructor(private readonly deps: { variants: VariantRepository; stock: StockRepository }) {}

  async execute(input: ListStockMovementsInput): Promise<Paginated<StockMovement>> {
    if (!(await this.deps.variants.findById(input.variantId))) {
      throw new NotFoundError("variant not found");
    }
    return this.deps.stock.listByVariant(input.variantId, { page: input.page, limit: input.limit });
  }
}

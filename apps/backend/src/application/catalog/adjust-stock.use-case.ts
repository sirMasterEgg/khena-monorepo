import { assertSufficientStock, assertValidAdjustment } from "../../domain/catalog/stock";
import { BusinessRuleError, NotFoundError } from "../../domain/shared/errors";
import type { IdGenerator } from "../ports/id-generator.port";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { appendStockMovements } from "./stock-movements";

export interface AdjustStockInput {
  variantId: string;
  quantity: number;
  note: string;
}

export class AdjustStockUseCase
  implements UseCase<AdjustStockInput, { variantId: string; stock: number }>
{
  readonly name = "catalog.stock.adjust";

  constructor(private readonly deps: { ids: IdGenerator; uow: UnitOfWork }) {}

  async execute(
    input: AdjustStockInput,
    ctx: ActionContext,
  ): Promise<{ variantId: string; stock: number }> {
    assertValidAdjustment(input.quantity);
    const note = input.note.trim();
    if (note.length < 3 || note.length > 500) throw new BusinessRuleError("invalid note");

    return this.deps.uow.run(async (repos) => {
      // Kunci baris varian dulu supaya dua penyesuaian/checkout bersamaan untuk varian yang
      // sama berjalan berurutan, lalu saldo dibaca setelah kunci didapat.
      const [variant] = await repos.variants.lockForUpdate([input.variantId]);
      if (!variant) throw new NotFoundError("variant not found");
      const current = (await repos.stock.balances([variant.id])).get(variant.id) ?? 0;
      assertSufficientStock(variant.sku, current, input.quantity);
      await appendStockMovements(
        repos,
        [
          {
            id: this.deps.ids.next(),
            variantId: variant.id,
            quantity: input.quantity,
            reason: "adjustment",
            referenceId: null,
            note,
          },
        ],
        ctx,
        this.deps.ids,
      );
      return { variantId: variant.id, stock: current + input.quantity };
    });
  }
}

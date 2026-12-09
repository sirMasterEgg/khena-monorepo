import type { ProductRepository } from "../../domain/catalog/product.repository";
import { NotFoundError } from "../../domain/shared/errors";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

export class DeleteProductUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "catalog.product.delete";

  constructor(private readonly deps: { products: ProductRepository; uow: UnitOfWork }) {}

  async execute(input: { id: string }, ctx: ActionContext): Promise<{ id: string }> {
    const product = await this.deps.products.findById(input.id);
    if (!product) throw new NotFoundError("product not found");
    // Cascade eksplisit dalam satu transaksi (00 §5.3). Ledger stok dan objek di storage tidak disentuh.
    await this.deps.uow.run(async (repos) => {
      await repos.variants.softDeleteByProduct(product.id, ctx.actor);
      await repos.productImages.softDeleteByProduct(product.id, ctx.actor);
      await repos.products.softDelete(product.id, ctx.actor);
    });
    return { id: product.id };
  }
}

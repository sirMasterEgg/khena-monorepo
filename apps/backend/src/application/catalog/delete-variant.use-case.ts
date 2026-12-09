import { assertPublishable } from "../../domain/catalog/product";
import type { ProductRepository } from "../../domain/catalog/product.repository";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import { BusinessRuleError, NotFoundError } from "../../domain/shared/errors";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

export class DeleteVariantUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "catalog.variant.delete";

  constructor(
    private readonly deps: { products: ProductRepository; variants: VariantRepository },
  ) {}

  async execute(input: { id: string }, ctx: ActionContext): Promise<{ id: string }> {
    const variant = await this.deps.variants.findById(input.id);
    if (!variant) throw new NotFoundError("variant not found");

    const siblings = await this.deps.variants.listByProduct(variant.productId);
    if (siblings.length <= 1) throw new BusinessRuleError("product must have at least one variant");

    const product = await this.deps.products.findById(variant.productId);
    if (product?.status === "published") {
      assertPublishable(siblings.filter((sibling) => sibling.id !== variant.id));
    }
    await this.deps.variants.softDelete(variant.id, ctx.actor);
    return { id: variant.id };
  }
}

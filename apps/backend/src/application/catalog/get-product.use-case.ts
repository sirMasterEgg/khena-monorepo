import type { UseCase } from "../shared/use-case";
import { loadProductDetail, type ProductDetail, type ProductDetailDeps } from "./product-detail";

export class GetProductUseCase implements UseCase<{ id: string }, ProductDetail> {
  readonly name = "catalog.product.get";

  constructor(private readonly deps: ProductDetailDeps) {}

  execute(input: { id: string }): Promise<ProductDetail> {
    return loadProductDetail(this.deps, input.id);
  }
}

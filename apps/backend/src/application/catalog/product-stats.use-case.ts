import type { ProductRepository, ProductStats } from "../../domain/catalog/product.repository";
import type { UseCase } from "../shared/use-case";

export class ProductStatsUseCase implements UseCase<undefined, ProductStats> {
  readonly name = "catalog.product.stats";
  constructor(private readonly deps: { products: ProductRepository }) {}
  execute() {
    return this.deps.products.stats();
  }
}

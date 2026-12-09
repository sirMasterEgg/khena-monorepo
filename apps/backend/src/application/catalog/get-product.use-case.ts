import type { ProductRepository } from "../../domain/catalog/product.repository";
import type { StockRepository } from "../../domain/catalog/stock.repository";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import type { UseCase } from "../shared/use-case";
import { loadProductDetail, type ProductDetail } from "./product-detail";

export class GetProductUseCase implements UseCase<{ id: string }, ProductDetail> {
  readonly name = "catalog.product.get";

  constructor(
    private readonly deps: {
      products: ProductRepository;
      variants: VariantRepository;
      stock: StockRepository;
    },
  ) {}

  execute(input: { id: string }): Promise<ProductDetail> {
    return loadProductDetail(this.deps, input.id);
  }
}

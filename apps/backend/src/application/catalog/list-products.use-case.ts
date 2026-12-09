import type { ProductListQuery, ProductRepository } from "../../domain/catalog/product.repository";
import type { Paginated } from "../../domain/shared/pagination";
import type { FileStorage } from "../ports/file-storage.port";
import type { UseCase } from "../shared/use-case";
import type { ProductListItem } from "./product-detail";

export class ListProductsUseCase implements UseCase<ProductListQuery, Paginated<ProductListItem>> {
  readonly name = "catalog.product.list";

  constructor(private readonly deps: { products: ProductRepository; storage: FileStorage }) {}

  async execute(input: ProductListQuery): Promise<Paginated<ProductListItem>> {
    const result = await this.deps.products.list(input);
    return {
      ...result,
      items: result.items.map((row) => ({
        ...row,
        thumbnailUrl: row.thumbnailKey ? this.deps.storage.publicUrl(row.thumbnailKey) : null,
      })),
    };
  }
}

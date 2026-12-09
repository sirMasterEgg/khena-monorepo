import type { PublicProductSummaryDto } from "@khena/shared";
import type { Paginated } from "../../domain/shared/pagination";
import type { FileStorage } from "../ports/file-storage.port";
import type { PublicCatalogQuery, PublicProductListQuery } from "../ports/public-catalog.query";
import type { UseCase } from "../shared/use-case";

export class ListPublicProductsUseCase
  implements UseCase<PublicProductListQuery, Paginated<PublicProductSummaryDto>>
{
  readonly name = "catalog.public_product.list";

  constructor(private readonly deps: { catalog: PublicCatalogQuery; storage: FileStorage }) {}

  async execute(input: PublicProductListQuery): Promise<Paginated<PublicProductSummaryDto>> {
    const { items, total } = await this.deps.catalog.listProducts(input);
    return {
      items: items.map((row) => ({
        id: row.id,
        slug: row.slug,
        name: row.name,
        category: row.category,
        image: row.imageKey
          ? { url: this.deps.storage.publicUrl(row.imageKey), altText: row.imageAlt }
          : null,
        price: row.price,
        compareAtPrice: row.compareAtPrice,
        inStock: row.inStock,
      })),
      total,
      page: input.page,
      limit: input.limit,
    };
  }
}

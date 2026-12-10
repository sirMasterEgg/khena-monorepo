import type { PublicProductSummaryDto } from "@khena/shared";
import type { Paginated } from "../../domain/shared/pagination";
import type { FileStorage } from "../ports/file-storage.port";
import type { PublicCatalogQuery, PublicProductListQuery } from "../ports/public-catalog.query";
import type { UseCase } from "../shared/use-case";
import { toPublicProductSummary } from "./public-catalog-mapper";

export class ListPublicProductsUseCase
  implements UseCase<PublicProductListQuery, Paginated<PublicProductSummaryDto>>
{
  readonly name = "catalog.public_product.list";

  constructor(private readonly deps: { catalog: PublicCatalogQuery; storage: FileStorage }) {}

  async execute(input: PublicProductListQuery): Promise<Paginated<PublicProductSummaryDto>> {
    const { items, total } = await this.deps.catalog.listProducts(input);
    return {
      items: items.map((row) => toPublicProductSummary(row, this.deps.storage)),
      total,
      page: input.page,
      limit: input.limit,
    };
  }
}

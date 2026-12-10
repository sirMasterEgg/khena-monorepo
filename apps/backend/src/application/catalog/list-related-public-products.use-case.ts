import type { PublicProductSummaryDto } from "@khena/shared";
import type { FileStorage } from "../ports/file-storage.port";
import type { PublicCatalogQuery } from "../ports/public-catalog.query";
import type { UseCase } from "../shared/use-case";
import { findPublicProduct } from "./get-public-product.use-case";
import { toPublicProductSummary } from "./public-catalog-mapper";

/** Jumlah maksimum produk terkait (sama dengan storefront lama). */
export const RELATED_PRODUCTS_LIMIT = 8;

export class ListRelatedPublicProductsUseCase
  implements UseCase<{ key: string }, PublicProductSummaryDto[]>
{
  readonly name = "catalog.public_product.related";

  constructor(private readonly deps: { catalog: PublicCatalogQuery; storage: FileStorage }) {}

  async execute(input: { key: string }): Promise<PublicProductSummaryDto[]> {
    const product = await findPublicProduct(this.deps, [
      { by: "baseSku", value: input.key.toUpperCase() },
      { by: "slug", value: input.key },
    ]);
    const rows = await this.deps.catalog.listRelatedProducts(product.id, RELATED_PRODUCTS_LIMIT);
    return rows.map((row) => toPublicProductSummary(row, this.deps.storage));
  }
}

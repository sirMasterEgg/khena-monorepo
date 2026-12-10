import type { PublicCollectionDto } from "@khena/shared";
import type { Paginated } from "../../domain/shared/pagination";
import type { FileStorage } from "../ports/file-storage.port";
import type { PublicCatalogQuery } from "../ports/public-catalog.query";
import type { UseCase } from "../shared/use-case";

/** Storefront: hanya collection `published`. */
export class ListPublicCollectionsUseCase
  implements UseCase<{ page: number; limit: number }, Paginated<PublicCollectionDto>>
{
  readonly name = "catalog.public_collection.list";

  constructor(private readonly deps: { catalog: PublicCatalogQuery; storage: FileStorage }) {}

  async execute(input: { page: number; limit: number }) {
    const { items, total } = await this.deps.catalog.listCollections(input);
    const url = (key: string | null) => (key ? this.deps.storage.publicUrl(key) : null);
    return {
      items: items.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        coverImage: url(row.coverKey),
        heroImage: url(row.bannerKey),
        totalProducts: row.totalProducts,
        hasSoldOutProduct: row.hasSoldOutProduct,
      })),
      total,
      page: input.page,
      limit: input.limit,
    };
  }
}

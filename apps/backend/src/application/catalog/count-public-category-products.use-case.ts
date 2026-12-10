import type { Paginated } from "../../domain/shared/pagination";
import type { PublicCatalogQuery } from "../ports/public-catalog.query";
import type { UseCase } from "../shared/use-case";

/** Storefront: jumlah produk layak tayang per kategori published, tanpa satu panggilan daftar per kategori. */
export class CountPublicCategoryProductsUseCase
  implements UseCase<undefined, Paginated<{ slug: string; count: number }>>
{
  readonly name = "catalog.public_category.count_products";

  constructor(private readonly deps: { catalog: PublicCatalogQuery }) {}

  /** Satu halaman berisi semua kategori (jumlah kategori kecil); `limit` minimal 1 supaya meta valid. */
  async execute() {
    const items = await this.deps.catalog.countProductsByCategory();
    return { items, total: items.length, page: 1, limit: Math.max(items.length, 1) };
  }
}

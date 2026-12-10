import type { PublicRoomTypeDto } from "@khena/shared";
import type { Paginated } from "../../domain/shared/pagination";
import type { PublicCatalogQuery } from "../ports/public-catalog.query";
import type { UseCase } from "../shared/use-case";

/**
 * Storefront: daftar room type aktif beserta kategori `published`-nya (room type tanpa kategori
 * tetap tampil dengan array kosong). Paginasi per room type.
 */
export class ListPublicCategoriesUseCase
  implements
    UseCase<{ roomSlug?: string; page: number; limit: number }, Paginated<PublicRoomTypeDto>>
{
  readonly name = "catalog.public_category.list";

  constructor(private readonly deps: { catalog: PublicCatalogQuery }) {}

  async execute(input: { roomSlug?: string; page: number; limit: number }) {
    const { items, total } = await this.deps.catalog.listRoomTypes(input);
    return { items, total, page: input.page, limit: input.limit };
  }
}

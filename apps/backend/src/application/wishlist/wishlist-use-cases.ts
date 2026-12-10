import type { WishlistItemDto } from "@khena/shared";
import { NotFoundError } from "../../domain/shared/errors";
import type { PageQuery, Paginated } from "../../domain/shared/pagination";
import { toPublicProductSummary } from "../catalog/public-catalog-mapper";
import type { FileStorage } from "../ports/file-storage.port";
import type { IdGenerator } from "../ports/id-generator.port";
import type { PublicCatalogQuery } from "../ports/public-catalog.query";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

interface UserSku {
  userId: string;
  /** Base SKU produk (tidak peka huruf besar/kecil). */
  sku: string;
}

/** Idempoten: `created` false bila produk sudah ada di wishlist (controller membalas 200, bukan 201). */
export class AddWishlistItemUseCase implements UseCase<UserSku, { sku: string; created: boolean }> {
  readonly name = "wishlist.item.add";

  constructor(
    private readonly deps: { uow: UnitOfWork; ids: IdGenerator; catalog: PublicCatalogQuery },
  ) {}

  async execute(input: UserSku, ctx: ActionContext): Promise<{ sku: string; created: boolean }> {
    // Hanya produk yang layak tayang yang boleh disimpan.
    const product = await this.deps.catalog.getProduct({
      by: "baseSku",
      value: input.sku.trim().toUpperCase(),
    });
    if (!product) throw new NotFoundError("product not found");
    const created = await this.deps.uow.run((repos) =>
      repos.wishlists.addIfAbsent(
        { id: this.deps.ids.next(), userId: input.userId, productId: product.id },
        ctx.actor,
      ),
    );
    return { sku: product.baseSku, created };
  }
}

export class ListWishlistItemsUseCase
  implements UseCase<PageQuery & { userId: string }, Paginated<WishlistItemDto>>
{
  readonly name = "wishlist.item.list";

  constructor(
    private readonly deps: { uow: UnitOfWork; catalog: PublicCatalogQuery; storage: FileStorage },
  ) {}

  async execute(input: PageQuery & { userId: string }): Promise<Paginated<WishlistItemDto>> {
    const entries = await this.deps.uow.run((repos) => repos.wishlists.listAllByUser(input.userId));
    const rows = await this.deps.catalog.listProductsByIds(entries.map((e) => e.productId));
    const byId = new Map(rows.map((row) => [row.id, row]));
    // Hanya produk layak tayang yang dihitung dan ditampilkan (yang di-unpublish/dihapus tersimpan
    // tapi tersembunyi). Penyaringan dilakukan sebelum paginasi supaya `total` dan halaman konsisten.
    const visible = entries.flatMap((entry): WishlistItemDto[] => {
      const row = byId.get(entry.productId);
      return row ? [{ id: entry.id, product: toPublicProductSummary(row, this.deps.storage) }] : [];
    });
    const start = (input.page - 1) * input.limit;
    return {
      items: visible.slice(start, start + input.limit),
      total: visible.length,
      page: input.page,
      limit: input.limit,
    };
  }
}

export class RemoveWishlistItemUseCase implements UseCase<UserSku, void> {
  readonly name = "wishlist.item.remove";

  constructor(private readonly deps: { uow: UnitOfWork }) {}

  async execute(input: UserSku, ctx: ActionContext): Promise<void> {
    await this.deps.uow.run(async (repos) => {
      // Produk yang sudah tidak tayang tetap bisa dikeluarkan dari wishlist.
      const product = await repos.products.findByBaseSku(input.sku.trim().toUpperCase());
      const removed = product
        ? await repos.wishlists.softDelete(input.userId, product.id, ctx.actor)
        : false;
      if (!removed) throw new NotFoundError("wishlist item not found");
    });
  }
}

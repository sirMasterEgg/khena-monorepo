import type { VariantVisibility } from "@khena/shared";
import type { ColorRepository } from "../../domain/catalog/color.repository";
import { assertPublishable } from "../../domain/catalog/product";
import type { ProductRepository } from "../../domain/catalog/product.repository";
import type { StockRepository } from "../../domain/catalog/stock.repository";
import { assertValidCompareAtPrice, assertValidPrice } from "../../domain/catalog/variant";
import type { VariantPatch, VariantRepository } from "../../domain/catalog/variant.repository";
import { NotFoundError } from "../../domain/shared/errors";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { type VariantView, withStock } from "./product-detail";

export interface UpdateVariantInput {
  id: string;
  colorId?: string | null;
  price?: number;
  compareAtPrice?: number | null;
  visibility?: VariantVisibility;
  sortOrder?: number;
}

/** SKU sengaja TIDAK bisa diubah: SKU dipakai order, ledger, dan integrasi luar. */
export class UpdateVariantUseCase implements UseCase<UpdateVariantInput, VariantView> {
  readonly name = "catalog.variant.update";

  constructor(
    private readonly deps: {
      products: ProductRepository;
      variants: VariantRepository;
      stock: StockRepository;
      colors: ColorRepository;
    },
  ) {}

  async execute(input: UpdateVariantInput, ctx: ActionContext): Promise<VariantView> {
    const existing = await this.deps.variants.findById(input.id);
    if (!existing) throw new NotFoundError("variant not found");

    const price = input.price ?? existing.price;
    const compareAtPrice =
      input.compareAtPrice !== undefined ? input.compareAtPrice : existing.compareAtPrice;
    if (input.price !== undefined || input.compareAtPrice !== undefined) {
      assertValidPrice(price);
      assertValidCompareAtPrice(price, compareAtPrice);
    }

    if (input.colorId && input.colorId !== existing.colorId) {
      if (!(await this.deps.colors.findById(input.colorId))) {
        throw new NotFoundError("color not found");
      }
    }

    if (input.visibility === "hidden" && existing.visibility === "visible") {
      const product = await this.deps.products.findById(existing.productId);
      if (product?.status === "published") {
        const siblings = await this.deps.variants.listByProduct(existing.productId);
        assertPublishable(siblings.filter((variant) => variant.id !== existing.id));
      }
    }

    const patch: VariantPatch = {
      ...(input.colorId !== undefined ? { colorId: input.colorId } : {}),
      ...(input.price !== undefined ? { price: input.price } : {}),
      ...(input.compareAtPrice !== undefined ? { compareAtPrice: input.compareAtPrice } : {}),
      ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    };
    if (Object.keys(patch).length > 0) {
      await this.deps.variants.update(existing.id, patch, ctx.actor);
    }

    const updated = await this.deps.variants.findById(existing.id);
    if (!updated) throw new Error("variant missing after update");
    const [view] = await withStock(this.deps.stock, [updated]);
    if (!view) throw new Error("variant view missing");
    return view;
  }
}

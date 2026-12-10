import type { VariantVisibility } from "@khena/shared";
import type { ColorRepository } from "../../domain/catalog/color.repository";
import { assertPublishable } from "../../domain/catalog/product";
import type { ProductRepository } from "../../domain/catalog/product.repository";
import type { StockRepository } from "../../domain/catalog/stock.repository";
import type { VariantPatch, VariantRepository } from "../../domain/catalog/variant.repository";
import { NotFoundError } from "../../domain/shared/errors";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { type VariantView, withStock } from "./product-detail";
import { resolvePricing } from "./product-extras";

export interface UpdateVariantInput {
  id: string;
  colorId?: string | null;
  price?: number;
  discountPercent?: number | null;
  capitalPrice?: number;
  marketplacePrice?: number | null;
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

    const pricingChanged =
      input.price !== undefined ||
      input.discountPercent !== undefined ||
      input.capitalPrice !== undefined ||
      input.marketplacePrice !== undefined;
    const pricing = pricingChanged ? resolvePricing(existing, input) : null;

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
      ...(pricing
        ? {
            price: pricing.price,
            compareAtPrice: pricing.compareAtPrice,
            discountPercent: pricing.discountPercent,
            capitalPrice: pricing.capitalPrice,
            marketplacePrice: pricing.marketplacePrice,
          }
        : {}),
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

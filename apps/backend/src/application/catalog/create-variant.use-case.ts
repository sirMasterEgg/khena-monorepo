import type { VariantVisibility } from "@khena/shared";
import type { ColorRepository } from "../../domain/catalog/color.repository";
import { normalizeSku } from "../../domain/catalog/product";
import type { ProductRepository } from "../../domain/catalog/product.repository";
import { assertValidInitialStock } from "../../domain/catalog/stock";
import type { StockRepository } from "../../domain/catalog/stock.repository";
import { assertVariantSku, MAX_VARIANTS_PER_PRODUCT } from "../../domain/catalog/variant";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";
import type { IdGenerator } from "../ports/id-generator.port";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { type VariantView, withStock } from "./product-detail";
import { resolvePricing } from "./product-extras";
import { appendStockMovements } from "./stock-movements";

export interface CreateVariantInput {
  productId: string;
  sku: string;
  colorId?: string | null;
  price: number;
  discountPercent?: number | null;
  capitalPrice?: number;
  marketplacePrice?: number | null;
  visibility: VariantVisibility;
  sortOrder?: number;
  initialStock?: number;
}

export class CreateVariantUseCase implements UseCase<CreateVariantInput, VariantView> {
  readonly name = "catalog.variant.create";

  constructor(
    private readonly deps: {
      products: ProductRepository;
      variants: VariantRepository;
      stock: StockRepository;
      colors: ColorRepository;
      ids: IdGenerator;
      uow: UnitOfWork;
    },
  ) {}

  async execute(input: CreateVariantInput, ctx: ActionContext): Promise<VariantView> {
    const product = await this.deps.products.findById(input.productId);
    if (!product) throw new NotFoundError("product not found");

    const sku = normalizeSku(input.sku);
    const colorId = input.colorId ?? null;
    const initialStock = input.initialStock ?? 0;
    assertVariantSku(product.baseSku, sku);
    const pricing = resolvePricing(null, input);
    assertValidInitialStock(initialStock);

    const existing = await this.deps.variants.listByProduct(product.id);
    if (existing.length >= MAX_VARIANTS_PER_PRODUCT) {
      throw new BusinessRuleError(`product allows at most ${MAX_VARIANTS_PER_PRODUCT} variants`);
    }
    if ((await this.deps.variants.findBySkus([sku])).length > 0) {
      throw new ConflictError("sku already exists");
    }
    if (colorId && !(await this.deps.colors.findById(colorId))) {
      throw new NotFoundError("color not found");
    }

    const variantId = this.deps.ids.next();
    await this.deps.uow.run(async (repos) => {
      await repos.variants.createMany(
        [
          {
            id: variantId,
            productId: product.id,
            sku,
            colorId,
            price: pricing.price,
            compareAtPrice: pricing.compareAtPrice,
            discountPercent: pricing.discountPercent,
            capitalPrice: pricing.capitalPrice,
            marketplacePrice: pricing.marketplacePrice,
            visibility: input.visibility,
            sortOrder: input.sortOrder ?? existing.length,
          },
        ],
        ctx.actor,
      );
      if (initialStock > 0) {
        await appendStockMovements(
          repos,
          [
            {
              id: this.deps.ids.next(),
              variantId,
              quantity: initialStock,
              reason: "initial",
              referenceId: null,
              note: null,
            },
          ],
          ctx,
          this.deps.ids,
        );
      }
    });

    const created = await this.deps.variants.findById(variantId);
    if (!created) throw new Error("variant missing after create");
    const [view] = await withStock(this.deps.stock, [created]);
    if (!view) throw new Error("variant view missing");
    return view;
  }
}

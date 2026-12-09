import type { ProductImageRepository } from "../../domain/catalog/product-image.repository";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import { BusinessRuleError, NotFoundError } from "../../domain/shared/errors";
import type { FileStorage } from "../ports/file-storage.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { type ImageView, toImageView } from "./product-detail";

export interface UpdateProductImageInput {
  id: string;
  altText?: string | null;
  sortOrder?: number;
  variantId?: string | null;
}

export class UpdateProductImageUseCase implements UseCase<UpdateProductImageInput, ImageView> {
  readonly name = "catalog.product_image.update";

  constructor(
    private readonly deps: {
      productImages: ProductImageRepository;
      variants: VariantRepository;
      storage: FileStorage;
    },
  ) {}

  async execute(input: UpdateProductImageInput, ctx: ActionContext): Promise<ImageView> {
    const existing = await this.deps.productImages.findById(input.id);
    if (!existing) throw new NotFoundError("image not found");

    if (input.variantId) {
      const variant = await this.deps.variants.findById(input.variantId);
      if (!variant || variant.productId !== existing.productId) {
        throw new BusinessRuleError("variant does not belong to product");
      }
    }
    const updated = await this.deps.productImages.update(
      existing.id,
      {
        ...(input.altText !== undefined ? { altText: input.altText } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.variantId !== undefined ? { variantId: input.variantId } : {}),
      },
      ctx.actor,
    );
    return toImageView(updated, this.deps.storage);
  }
}

import type { ProductImageRepository } from "../../domain/catalog/product-image.repository";
import { NotFoundError } from "../../domain/shared/errors";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

/** Soft delete baris saja; objek di storage TIDAK dihapus supaya jejak audit lengkap. */
export class DeleteProductImageUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "catalog.product_image.delete";

  constructor(private readonly deps: { productImages: ProductImageRepository }) {}

  async execute(input: { id: string }, ctx: ActionContext): Promise<{ id: string }> {
    const image = await this.deps.productImages.findById(input.id);
    if (!image) throw new NotFoundError("image not found");
    await this.deps.productImages.softDelete(image.id, ctx.actor);
    return { id: image.id };
  }
}

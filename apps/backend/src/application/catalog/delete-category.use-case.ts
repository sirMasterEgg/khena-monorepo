import type { CategoryRepository } from "../../domain/catalog/category.repository";
import { ConflictError, NotFoundError } from "../../domain/shared/errors";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

export class DeleteCategoryUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "catalog.category.delete";

  constructor(private readonly deps: { categories: CategoryRepository }) {}

  async execute(input: { id: string }, ctx: ActionContext): Promise<{ id: string }> {
    const category = await this.deps.categories.findById(input.id);
    if (!category) throw new NotFoundError("category not found");
    if ((await this.deps.categories.countActiveProducts(category.id)) > 0) {
      throw new ConflictError("category has products");
    }
    await this.deps.categories.softDelete(category.id, ctx.actor);
    return { id: category.id };
  }
}

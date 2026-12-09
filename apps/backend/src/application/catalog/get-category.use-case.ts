import type { CategoryWithCount } from "../../domain/catalog/category";
import type { CategoryRepository } from "../../domain/catalog/category.repository";
import { NotFoundError } from "../../domain/shared/errors";
import type { UseCase } from "../shared/use-case";

export class GetCategoryUseCase implements UseCase<{ id: string }, CategoryWithCount> {
  readonly name = "catalog.category.get";

  constructor(private readonly deps: { categories: CategoryRepository }) {}

  async execute(input: { id: string }): Promise<CategoryWithCount> {
    const category = await this.deps.categories.findById(input.id);
    if (!category) throw new NotFoundError("category not found");
    return category;
  }
}

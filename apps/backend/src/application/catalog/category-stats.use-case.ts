import type { CategoryStats } from "../../domain/catalog/category";
import type { CategoryRepository } from "../../domain/catalog/category.repository";
import type { UseCase } from "../shared/use-case";

export class CategoryStatsUseCase implements UseCase<undefined, CategoryStats> {
  readonly name = "catalog.category.stats";
  constructor(private readonly deps: { categories: CategoryRepository }) {}
  execute() {
    return this.deps.categories.stats();
  }
}

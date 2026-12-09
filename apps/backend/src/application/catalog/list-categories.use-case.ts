import type { CategoryWithCount } from "../../domain/catalog/category";
import type {
  CategoryListQuery,
  CategoryRepository,
} from "../../domain/catalog/category.repository";
import type { Paginated } from "../../domain/shared/pagination";
import type { UseCase } from "../shared/use-case";

export class ListCategoriesUseCase
  implements UseCase<CategoryListQuery, Paginated<CategoryWithCount>>
{
  readonly name = "catalog.category.list";

  constructor(private readonly deps: { categories: CategoryRepository }) {}

  execute(input: CategoryListQuery) {
    return this.deps.categories.list(input);
  }
}

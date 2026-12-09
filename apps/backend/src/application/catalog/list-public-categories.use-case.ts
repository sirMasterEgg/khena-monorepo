import type { Category } from "../../domain/catalog/category";
import type { CategoryRepository } from "../../domain/catalog/category.repository";
import type { PageQuery, Paginated } from "../../domain/shared/pagination";
import type { UseCase } from "../shared/use-case";

/** Storefront: hanya kategori `published`. */
export class ListPublicCategoriesUseCase implements UseCase<PageQuery, Paginated<Category>> {
  readonly name = "catalog.public_category.list";

  constructor(private readonly deps: { categories: CategoryRepository }) {}

  execute(input: PageQuery) {
    return this.deps.categories.listPublished(input);
  }
}

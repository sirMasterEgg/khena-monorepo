import type { CatalogRepository, ProductQuery } from "../ports/catalog-repository.port";

export const listCategories = (repo: CatalogRepository) =>
  repo.listCategories({ page: 1, limit: 100 });

export const listProducts = (repo: CatalogRepository, query: ProductQuery) =>
  repo.listProducts({ ...query, search: query.search?.trim() || undefined });

export const getProduct = (repo: CatalogRepository, slug: string) => repo.getProduct(slug);

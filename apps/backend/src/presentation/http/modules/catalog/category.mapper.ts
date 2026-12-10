import type { CategoryDto, PublicCategoryDto } from "@khena/shared";
import type { Category, CategoryWithCount } from "../../../../domain/catalog/category";

export function toCategoryDto(category: CategoryWithCount): CategoryDto {
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    status: category.status,
    sortOrder: category.sortOrder,
    productCount: category.productCount,
    roomType: category.roomType,
    createdAt: category.createdAt.toISOString(),
    createdBy: category.createdBy,
    updatedAt: category.updatedAt.toISOString(),
    updatedBy: category.updatedBy,
  };
}

export function toPublicCategoryDto(category: Category): PublicCategoryDto {
  return { id: category.id, name: category.name, slug: category.slug };
}

import {
  CATEGORY_STATUSES,
  PRODUCT_STATUSES,
  STOCK_MOVEMENT_REASONS,
  VARIANT_VISIBILITIES,
} from "@khena/shared";
import { t } from "elysia";
import { literalUnion } from "../../schemas/common";

// Skema response untuk DTO di @khena/shared/dto/catalog.ts. Bentuknya HARUS sama dengan DTO.
const audit = {
  createdAt: t.String(),
  createdBy: t.String(),
  updatedAt: t.String(),
  updatedBy: t.String(),
};

export const categoryStatusSchema = literalUnion(CATEGORY_STATUSES);
export const productStatusSchema = literalUnion(PRODUCT_STATUSES);
export const variantVisibilitySchema = literalUnion(VARIANT_VISIBILITIES);
export const stockReasonSchema = literalUnion(STOCK_MOVEMENT_REASONS);

export const categoryDtoSchema = t.Object({
  id: t.String(),
  name: t.String(),
  slug: t.String(),
  status: categoryStatusSchema,
  sortOrder: t.Number(),
  productCount: t.Number(),
  ...audit,
});

export const colorDtoSchema = t.Object({
  id: t.String(),
  name: t.String(),
  hexCode: t.String(),
  ...audit,
});

export const publicCategoryDtoSchema = t.Object({
  id: t.String(),
  name: t.String(),
  slug: t.String(),
});

export const idParams = t.Object({ id: t.String({ format: "uuid" }) });
export const searchQuery = { search: t.Optional(t.String({ maxLength: 100 })) };

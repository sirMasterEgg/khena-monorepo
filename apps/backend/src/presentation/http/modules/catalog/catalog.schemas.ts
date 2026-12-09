import {
  CATEGORY_STATUSES,
  PRODUCT_STATUSES,
  STOCK_MOVEMENT_REASONS,
  VARIANT_VISIBILITIES,
} from "@khena/shared";
import { type TSchema, t } from "elysia";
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

// ---------- Produk, varian, stok ----------

const nullable = <T extends TSchema>(schema: T) => t.Union([schema, t.Null()]);

export const productImageDtoSchema = t.Object({
  id: t.String(),
  url: t.String(),
  altText: nullable(t.String()),
  variantId: nullable(t.String()),
  sortOrder: t.Number(),
});

export const adminVariantDtoSchema = t.Object({
  id: t.String(),
  sku: t.String(),
  color: nullable(t.Object({ id: t.String(), name: t.String(), hexCode: t.String() })),
  price: t.Number(),
  compareAtPrice: nullable(t.Number()),
  visibility: variantVisibilitySchema,
  sortOrder: t.Number(),
  stock: t.Number(),
  ...audit,
});

export const adminProductListItemDtoSchema = t.Object({
  id: t.String(),
  name: t.String(),
  slug: t.String(),
  baseSku: t.String(),
  status: productStatusSchema,
  category: t.Object({ id: t.String(), name: t.String() }),
  variantCount: t.Number(),
  totalStock: t.Number(),
  minPrice: nullable(t.Number()),
  maxPrice: nullable(t.Number()),
  thumbnailUrl: nullable(t.String()),
  updatedAt: t.String(),
  updatedBy: t.String(),
});

export const adminProductDetailDtoSchema = t.Object({
  id: t.String(),
  name: t.String(),
  slug: t.String(),
  baseSku: t.String(),
  description: t.String(),
  materials: nullable(t.String()),
  status: productStatusSchema,
  category: t.Object({ id: t.String(), name: t.String() }),
  weightGrams: t.Number(),
  lengthCm: nullable(t.Number()),
  widthCm: nullable(t.Number()),
  heightCm: nullable(t.Number()),
  minStockAlert: t.Number(),
  variants: t.Array(adminVariantDtoSchema),
  images: t.Array(productImageDtoSchema),
  ...audit,
});

export const stockMovementDtoSchema = t.Object({
  id: t.String(),
  variantId: t.String(),
  quantity: t.Number(),
  reason: stockReasonSchema,
  referenceId: nullable(t.String()),
  note: nullable(t.String()),
  balanceAfter: t.Number(),
  createdAt: t.String(),
  createdBy: t.String(),
});

export const stockLevelSchema = t.Object({ variantId: t.String(), stock: t.Number() });

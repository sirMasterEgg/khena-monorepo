import {
  CATEGORY_STATUSES,
  PRODUCT_STATUSES,
  STOCK_MOVEMENT_REASONS,
  VARIANT_VISIBILITIES,
} from "@khena/shared";
import { type TSchema, t } from "elysia";
import { literalUnion } from "../../schemas/common";
import { mediaFileDtoSchema } from "../media/media.schemas";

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
  roomType: t.Object({ id: t.String(), name: t.String() }),
  ...audit,
});

export const categoryStatsDtoSchema = t.Object({
  totalCategories: t.Number(),
  publishedCategories: t.Number(),
  draftCategories: t.Number(),
  roomGroups: t.Number(),
});

export const roomTypeDtoSchema = t.Object({
  id: t.String(),
  name: t.String(),
  slug: t.String(),
  sortOrder: t.Number(),
  categoryCount: t.Number(),
  ...audit,
});

export const finishDtoSchema = t.Object({ id: t.String(), name: t.String(), ...audit });

export const careInstructionDtoSchema = t.Object({
  id: t.String(),
  instruction: t.String(),
  sortOrder: t.Number(),
});

export const adminCareInstructionDtoSchema = t.Object({
  id: t.String(),
  instruction: t.String(),
  sortOrder: t.Number(),
  ...audit,
});

export const colorDtoSchema = t.Object({
  id: t.String(),
  name: t.String(),
  hexCode: t.String(),
  finish: t.Union([t.Object({ id: t.String(), name: t.String() }), t.Null()]),
  swatch: t.Union([mediaFileDtoSchema, t.Null()]),
  notes: t.Union([t.String(), t.Null()]),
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
  mediaId: nullable(t.String()),
  sortOrder: t.Number(),
});

export const adminVariantDtoSchema = t.Object({
  id: t.String(),
  sku: t.String(),
  color: nullable(t.Object({ id: t.String(), name: t.String(), hexCode: t.String() })),
  price: t.Number(),
  compareAtPrice: nullable(t.Number()),
  discountPercent: nullable(t.Number()),
  capitalPrice: t.Number(),
  marketplacePrice: nullable(t.Number()),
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
  depthCm: nullable(t.Number()),
  widthCm: nullable(t.Number()),
  heightCm: nullable(t.Number()),
  minStockAlert: t.Number(),
  boxDimension: t.Object({
    widthCm: nullable(t.Number()),
    depthCm: nullable(t.Number()),
    heightCm: nullable(t.Number()),
    weightGrams: nullable(t.Number()),
    media: nullable(mediaFileDtoSchema),
  }),
  productDimensionMedia: nullable(mediaFileDtoSchema),
  media: t.Array(mediaFileDtoSchema),
  careInstructions: t.Array(careInstructionDtoSchema),
  variants: t.Array(adminVariantDtoSchema),
  images: t.Array(productImageDtoSchema),
  ...audit,
});

export const productStatsDtoSchema = t.Object({
  totalProducts: t.Number(),
  totalInventory: t.Number(),
  totalOutOfStock: t.Number(),
  totalPublished: t.Number(),
  totalDraft: t.Number(),
  totalScheduled: t.Number(),
  totalArchived: t.Number(),
});

export const productImportResultDtoSchema = t.Object({
  total: t.Number(),
  success: t.Number(),
  failed: t.Number(),
  results: t.Array(
    t.Object({
      row: t.Number(),
      baseSku: t.String(),
      status: t.Union([t.Literal("success"), t.Literal("failed")]),
      productId: t.Optional(t.String()),
      error: t.Optional(t.String()),
    }),
  ),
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

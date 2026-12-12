import type {
  CategoryStatus,
  CollectionStatus,
  ProductStatus,
  StockMovementReason,
  VariantVisibility,
} from "@khena/shared";
import { sql } from "drizzle-orm";
import {
  bigint,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { auditColumns } from "./audit-columns";
import { media } from "./media";

export const roomTypes = pgTable(
  "room_types",
  {
    id: uuid("id").primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    slug: varchar("slug", { length: 120 }).notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    ...auditColumns,
  },
  (t) => [uniqueIndex("room_types_slug_unique").on(t.slug).where(sql`${t.deletedAt} is null`)],
);

export const finishes = pgTable(
  "finishes",
  {
    id: uuid("id").primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("finishes_name_unique")
      .on(sql`lower(${t.name})`)
      .where(sql`${t.deletedAt} is null`),
  ],
);

export const careInstructions = pgTable(
  "care_instructions",
  {
    id: uuid("id").primaryKey(),
    instruction: text("instruction").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("care_instructions_instruction_unique")
      .on(sql`lower(${t.instruction})`)
      .where(sql`${t.deletedAt} is null`),
    index("care_instructions_deleted_at_idx").on(t.deletedAt),
  ],
);

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey(),
    roomTypeId: uuid("room_type_id")
      .notNull()
      .references(() => roomTypes.id),
    name: varchar("name", { length: 120 }).notNull(),
    slug: varchar("slug", { length: 120 }).notNull(),
    status: varchar("status", { length: 30 }).notNull().$type<CategoryStatus>(),
    sortOrder: integer("sort_order").notNull().default(0),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("categories_slug_unique").on(t.slug).where(sql`${t.deletedAt} is null`),
    index("categories_deleted_at_idx").on(t.deletedAt),
  ],
);

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id),
    name: varchar("name", { length: 200 }).notNull(),
    slug: varchar("slug", { length: 120 }).notNull(),
    baseSku: varchar("base_sku", { length: 40 }).notNull(),
    description: text("description").notNull(),
    materials: text("materials"),
    status: varchar("status", { length: 30 }).notNull().$type<ProductStatus>(),
    weightGrams: integer("weight_grams").notNull(),
    depthCm: integer("depth_cm"),
    widthCm: integer("width_cm"),
    heightCm: integer("height_cm"),
    productDimensionMediaId: uuid("product_dimension_media_id").references(() => media.id),
    boxWidthCm: integer("box_width_cm"),
    boxDepthCm: integer("box_depth_cm"),
    boxHeightCm: integer("box_height_cm"),
    boxWeightGrams: integer("box_weight_grams"),
    boxDimensionMediaId: uuid("box_dimension_media_id").references(() => media.id),
    minStockAlert: integer("min_stock_alert").notNull().default(0),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("products_slug_unique").on(t.slug).where(sql`${t.deletedAt} is null`),
    uniqueIndex("products_base_sku_unique").on(t.baseSku).where(sql`${t.deletedAt} is null`),
    index("products_category_id_idx").on(t.categoryId),
    index("products_status_idx").on(t.status),
    index("products_deleted_at_idx").on(t.deletedAt),
  ],
);

export const colors = pgTable(
  "colors",
  {
    id: uuid("id").primaryKey(),
    name: varchar("name", { length: 60 }).notNull(),
    hexCode: varchar("hex_code", { length: 7 }).notNull(),
    finishId: uuid("finish_id").references(() => finishes.id),
    swatchMediaId: uuid("swatch_media_id").references(() => media.id),
    notes: text("notes"),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("colors_name_unique").on(sql`lower(${t.name})`).where(sql`${t.deletedAt} is null`),
    index("colors_deleted_at_idx").on(t.deletedAt),
  ],
);

export const productVariants = pgTable(
  "product_variants",
  {
    id: uuid("id").primaryKey(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id),
    sku: varchar("sku", { length: 64 }).notNull(),
    colorId: uuid("color_id").references(() => colors.id),
    // Uang: rupiah bulat (00 §5.1).
    price: bigint("price", { mode: "number" }).notNull(),
    compareAtPrice: bigint("compare_at_price", { mode: "number" }),
    discountPercent: integer("discount_percent"),
    capitalPrice: bigint("capital_price", { mode: "number" }).notNull().default(0),
    marketplacePrice: bigint("marketplace_price", { mode: "number" }),
    visibility: varchar("visibility", { length: 30 }).notNull().$type<VariantVisibility>(),
    sortOrder: integer("sort_order").notNull().default(0),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("product_variants_sku_unique").on(t.sku).where(sql`${t.deletedAt} is null`),
    index("product_variants_product_id_idx").on(t.productId),
    index("product_variants_color_id_idx").on(t.colorId),
    index("product_variants_deleted_at_idx").on(t.deletedAt),
  ],
);

/**
 * Ledger stok, APPEND-ONLY (00 §5.3): stok = SUM(quantity). Tidak pernah di-update atau dihapus;
 * koreksi = baris baru dengan quantity berlawanan. Kolom audit tetap ada.
 */
export const stockMovements = pgTable(
  "stock_movements",
  {
    id: uuid("id").primaryKey(),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id),
    quantity: integer("quantity").notNull(),
    reason: varchar("reason", { length: 30 }).notNull().$type<StockMovementReason>(),
    referenceId: uuid("reference_id"),
    note: varchar("note", { length: 500 }),
    // Harga modal per unit saat baris dibuat (snapshot). Null untuk baris sebelum kolom ini ada.
    unitCost: bigint("unit_cost", { mode: "number" }),
    ...auditColumns,
  },
  (t) => [index("stock_movements_variant_created_idx").on(t.variantId, t.createdAt)],
);

export const productImages = pgTable(
  "product_images",
  {
    id: uuid("id").primaryKey(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id),
    // Gambar milik varian tertentu (opsional); null = gambar umum produk.
    variantId: uuid("variant_id").references(() => productVariants.id),
    // Diisi kalau gambar berasal dari media library (objectKey dkk disalin dari media).
    mediaId: uuid("media_id").references(() => media.id),
    objectKey: varchar("object_key", { length: 500 }).notNull(),
    mimeType: varchar("mime_type", { length: 100 }).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    altText: varchar("alt_text", { length: 255 }),
    sortOrder: integer("sort_order").notNull().default(0),
    ...auditColumns,
  },
  (t) => [
    index("product_images_product_id_idx").on(t.productId),
    index("product_images_variant_id_idx").on(t.variantId),
    index("product_images_deleted_at_idx").on(t.deletedAt),
  ],
);

export const collections = pgTable(
  "collections",
  {
    id: uuid("id").primaryKey(),
    name: varchar("name", { length: 200 }).notNull(),
    slug: varchar("slug", { length: 200 }).notNull(),
    description: text("description"),
    coverMediaId: uuid("cover_media_id").references(() => media.id),
    bannerMediaId: uuid("banner_media_id").references(() => media.id),
    status: varchar("status", { length: 30 }).notNull().default("draft").$type<CollectionStatus>(),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("collections_slug_unique").on(t.slug).where(sql`${t.deletedAt} is null`),
    index("collections_status_idx").on(t.status),
  ],
);

export const collectionItems = pgTable(
  "collection_items",
  {
    id: uuid("id").primaryKey(),
    collectionId: uuid("collection_id")
      .notNull()
      .references(() => collections.id),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id),
    sortOrder: integer("sort_order").notNull().default(0),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("collection_items_unique")
      .on(t.collectionId, t.variantId)
      .where(sql`${t.deletedAt} is null`),
    index("collection_items_variant_id_idx").on(t.variantId),
  ],
);

/** Showcase produk (lama: product_media_showcase). */
export const productMedia = pgTable(
  "product_media",
  {
    id: uuid("id").primaryKey(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id),
    mediaId: uuid("media_id")
      .notNull()
      .references(() => media.id),
    sortOrder: integer("sort_order").notNull().default(0),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("product_media_unique")
      .on(t.productId, t.mediaId)
      .where(sql`${t.deletedAt} is null`),
    index("product_media_product_id_idx").on(t.productId),
  ],
);

export const productCareInstructions = pgTable(
  "product_care_instructions",
  {
    id: uuid("id").primaryKey(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id),
    careInstructionId: uuid("care_instruction_id")
      .notNull()
      .references(() => careInstructions.id),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("product_care_instructions_unique")
      .on(t.productId, t.careInstructionId)
      .where(sql`${t.deletedAt} is null`),
    index("product_care_instructions_product_id_idx").on(t.productId),
  ],
);

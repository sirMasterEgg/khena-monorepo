import { t } from "elysia";
import { variantVisibilitySchema } from "./catalog.schemas";

const uuid = t.String({ format: "uuid" });
const nullableUuid = t.Union([uuid, t.Null()]);
const price = t.Integer({ minimum: 1, maximum: 1_000_000_000 });
const money = t.Integer({ minimum: 0, maximum: 1_000_000_000 });
const discountPercent = t.Union([t.Integer({ minimum: 0, maximum: 99 }), t.Null()]);
const marketplacePrice = t.Union([price, t.Null()]);
const imageMediaIds = t.Array(uuid, { maxItems: 20 });

/**
 * Field varian yang dipakai saat membuat produk dan menambah varian. `compareAtPrice` TIDAK
 * diterima: harga coret dihitung server dari `price` dan `discountPercent`.
 */
export const variantBodyFields = {
  sku: t.String({ minLength: 1, maxLength: 64 }),
  colorId: t.Optional(nullableUuid),
  price,
  discountPercent: t.Optional(discountPercent),
  capitalPrice: t.Optional(money),
  marketplacePrice: t.Optional(marketplacePrice),
  visibility: variantVisibilitySchema,
  sortOrder: t.Optional(t.Integer({ minimum: 0, maximum: 100000 })),
  initialStock: t.Optional(t.Integer({ minimum: 0, maximum: 100000 })),
};

export const variantBody = t.Object(variantBodyFields);

/** Varian saat membuat produk: sama dengan varian biasa, ditambah gambar dari media library. */
export const productVariantBody = t.Object({
  ...variantBodyFields,
  imageMediaIds: t.Optional(imageMediaIds),
});

/** Varian pada PATCH produk: ber-`id` = ubah sebagian, tanpa `id` = baru (sku, price, visibility wajib). */
export const variantUpsertBody = t.Object({
  id: t.Optional(uuid),
  sku: t.Optional(variantBodyFields.sku),
  colorId: variantBodyFields.colorId,
  price: t.Optional(price),
  discountPercent: variantBodyFields.discountPercent,
  capitalPrice: variantBodyFields.capitalPrice,
  marketplacePrice: variantBodyFields.marketplacePrice,
  visibility: t.Optional(variantVisibilitySchema),
  sortOrder: variantBodyFields.sortOrder,
  initialStock: variantBodyFields.initialStock,
  imageMediaIds: t.Optional(imageMediaIds),
});

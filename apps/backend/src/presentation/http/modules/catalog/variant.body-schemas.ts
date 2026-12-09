import { t } from "elysia";
import { variantVisibilitySchema } from "./catalog.schemas";

/** Field varian yang dipakai saat membuat produk dan menambah varian. */
export const variantBodyFields = {
  sku: t.String({ minLength: 1, maxLength: 64 }),
  colorId: t.Optional(t.Union([t.String({ format: "uuid" }), t.Null()])),
  price: t.Integer({ minimum: 1, maximum: 1_000_000_000 }),
  compareAtPrice: t.Optional(
    t.Union([t.Integer({ minimum: 1, maximum: 1_000_000_000 }), t.Null()]),
  ),
  visibility: variantVisibilitySchema,
  sortOrder: t.Optional(t.Integer({ minimum: 0, maximum: 100000 })),
  initialStock: t.Optional(t.Integer({ minimum: 0, maximum: 100000 })),
};

export const variantBody = t.Object(variantBodyFields);

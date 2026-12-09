import { PRODUCT_STATUSES, VARIANT_VISIBILITIES } from "@khena/shared";
import { z } from "zod";
import { isCompareAtPriceValid, isVariantSkuValid } from "../../../domain/catalog/variant-rules";

const optionalInt = (min: number, max: number, message: string) =>
  z.number().int(message).min(min, message).max(max, message).nullable();

export const infoFields = {
  categoryId: z.string().min(1, "Pilih kategori"),
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(200, "Nama maksimal 200 karakter"),
  slug: z
    .string()
    .trim()
    .max(120)
    .regex(/^([a-z0-9]+(-[a-z0-9]+)*)?$/, "Slug hanya huruf kecil, angka, dan tanda hubung"),
  baseSku: z
    .string()
    .trim()
    .min(1, "Base SKU wajib diisi")
    .max(40)
    .regex(/^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/, "Base SKU hanya huruf, angka, dan tanda hubung"),
  description: z.string().max(20000),
  materials: z.string().max(2000),
  status: z.enum(PRODUCT_STATUSES),
  weightGrams: z
    .number("Berat wajib diisi")
    .int()
    .min(1, "Berat minimal 1 gram")
    .max(1_000_000, "Berat maksimal 1.000.000 gram"),
  lengthCm: optionalInt(1, 100_000, "Dimensi tidak valid"),
  widthCm: optionalInt(1, 100_000, "Dimensi tidak valid"),
  heightCm: optionalInt(1, 100_000, "Dimensi tidak valid"),
  minStockAlert: z.number().int().min(0, "Minimal 0").max(1_000_000),
};

export const infoSchema = z.object(infoFields);
export type InfoValues = z.infer<typeof infoSchema>;

export const variantFields = {
  sku: z.string().trim().min(1, "SKU wajib diisi"),
  colorId: z.string().nullable(),
  price: z
    .number("Harga wajib diisi")
    .int()
    .min(1, "Harga minimal Rp1")
    .max(1_000_000_000, "Harga terlalu besar"),
  compareAtPrice: z.number().int().nullable(),
  visibility: z.enum(VARIANT_VISIBILITIES),
  initialStock: z.number().int().min(0, "Stok minimal 0").max(100_000),
};

export const variantSchema = z.object(variantFields);
export type VariantValues = z.infer<typeof variantSchema>;

/** Form tambah produk: info + 1–50 varian, dengan aturan lintas-field yang sama dengan backend. */
export const createProductSchema = z
  .object({
    ...infoFields,
    variants: z.array(variantSchema).min(1, "Minimal 1 varian").max(50, "Maksimal 50 varian"),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    value.variants.forEach((variant, index) => {
      const sku = variant.sku.trim().toUpperCase();
      if (!isVariantSkuValid(value.baseSku, variant.sku)) {
        ctx.addIssue({
          code: "custom",
          path: ["variants", index, "sku"],
          message: `SKU harus diawali ${value.baseSku.trim().toUpperCase()}-`,
        });
      }
      if (seen.has(sku))
        ctx.addIssue({ code: "custom", path: ["variants", index, "sku"], message: "SKU dobel" });
      seen.add(sku);
      if (!isCompareAtPriceValid(variant.price, variant.compareAtPrice)) {
        ctx.addIssue({
          code: "custom",
          path: ["variants", index, "compareAtPrice"],
          message: "Harga coret harus lebih besar dari harga",
        });
      }
    });
  });
export type CreateProductValues = z.infer<typeof createProductSchema>;

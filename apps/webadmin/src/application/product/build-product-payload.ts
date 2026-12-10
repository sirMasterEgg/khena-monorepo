// Fungsi murni: nilai form (bentuk backpanel lama) -> body backend. Tanpa I/O supaya mudah diuji.
import type { ProductStatus, VariantVisibility } from "@khena/shared";
import { kgToGrams } from "../../domain/catalog/weight";
import type { DimensionBody, ProductBody, VariantBody } from "../ports/product-repository.port";

export interface DimensionFormValues {
  width: number;
  depth: number;
  height: number;
  /** Kilogram, sama seperti form lama. */
  weight: number;
  /** uuid media; string kosong = belum dipilih. */
  image: string;
}

export interface VariantFormValues {
  /** Terisi = varian lama (dipertahankan saat PATCH). */
  id?: string | undefined;
  colorId: string;
  sku: string;
  visibility: VariantVisibility;
  price: number;
  capitalPrice: number;
  discountPercent?: number | undefined;
  /** Hanya tampilan; harga coret dihitung server dari price + discount. */
  comparePrice?: number | undefined;
  marketplacePrice?: number | undefined;
  initialStock: number;
  images: string[];
}

export interface ProductFormValues {
  productName: string;
  baseSku: string;
  categoryId: string;
  status: ProductStatus;
  description?: string | undefined;
  lowStockAlert?: number | undefined;
  materialInformation: string;
  careInstructionIds: string[];
  productDimension: DimensionFormValues;
  boxDimension: DimensionFormValues;
  media: string[];
  variant: VariantFormValues[];
}

/** Angka 0/kosong berarti "belum diisi" di form; backend menolak 0 sehingga dikirim sebagai null. */
const positiveOrNull = (value: number | undefined): number | null =>
  value !== undefined && Number.isFinite(value) && value > 0 ? value : null;

const cmOrNull = (value: number | undefined): number | null => {
  const positive = positiveOrNull(value);
  return positive === null ? null : Math.max(1, Math.round(positive));
};

function buildDimension(values: DimensionFormValues): DimensionBody {
  const kg = positiveOrNull(values.weight);
  return {
    widthCm: cmOrNull(values.width),
    depthCm: cmOrNull(values.depth),
    heightCm: cmOrNull(values.height),
    weightGrams: kg === null ? null : Math.max(1, kgToGrams(kg)),
    mediaId: values.image || null,
  };
}

function buildVariant(values: VariantFormValues, keepId: boolean): VariantBody {
  const body: VariantBody = {
    sku: values.sku.trim().toUpperCase(),
    colorId: values.colorId || null,
    price: values.price,
    discountPercent: values.discountPercent ?? 0,
    capitalPrice: values.capitalPrice,
    marketplacePrice: positiveOrNull(values.marketplacePrice),
    visibility: values.visibility,
    initialStock: values.initialStock,
    imageMediaIds: values.images,
  };
  // Dengan `id` = ubah varian yang ada; tanpa `id` = varian baru.
  return keepId && values.id ? { id: values.id, ...body } : body;
}

function buildPayload(values: ProductFormValues, keepVariantIds: boolean): ProductBody {
  return {
    name: values.productName.trim(),
    baseSku: values.baseSku.trim().toUpperCase(),
    categoryId: values.categoryId,
    status: values.status,
    description: values.description ?? "",
    materials: values.materialInformation.trim() || null,
    ...(values.lowStockAlert !== undefined ? { minStockAlert: values.lowStockAlert } : {}),
    productDimension: buildDimension(values.productDimension),
    boxDimension: buildDimension(values.boxDimension),
    careInstructionIds: values.careInstructionIds,
    mediaIds: values.media,
    variants: values.variant.map((variant) => buildVariant(variant, keepVariantIds)),
  };
}

/** Body POST /admin/products (produk baru belum punya varian tersimpan, jadi `id` dibuang). */
export const buildCreatePayload = (values: ProductFormValues): ProductBody =>
  buildPayload(values, false);

/**
 * Body PATCH /admin/products/:id dikirim lengkap. Varian ber-`id` = ubah, tanpa `id` = baru,
 * dan varian lama yang tidak ada di form dihapus oleh backend (instruksi 11 §5.2).
 */
export const buildUpdatePayload = (values: ProductFormValues): ProductBody =>
  buildPayload(values, true);

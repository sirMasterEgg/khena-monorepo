import type { VariantVisibility } from "@khena/shared";
import type {
  CareInstruction,
  CareInstructionRepository,
} from "../../domain/catalog/care-instruction";
import { assertValidDimension, assertValidWeight } from "../../domain/catalog/product";
import type { NewProduct } from "../../domain/catalog/product.repository";
import type { NewProductImage } from "../../domain/catalog/product-image.repository";
import {
  assertValidCapitalPrice,
  assertValidDiscountPercent,
  assertValidMarketplacePrice,
  assertValidPrice,
  computeCompareAtPrice,
} from "../../domain/catalog/variant";
import type { MediaFile } from "../../domain/media/media";
import type { MediaRepository } from "../../domain/media/media.repository";
import { BusinessRuleError, NotFoundError } from "../../domain/shared/errors";
import { assertReadyImage } from "../media/media-guards";
import type { IdGenerator } from "../ports/id-generator.port";

/** Dimensi produk atau dus. Lama: { width, depth, height, weight, image }. */
export interface DimensionInput {
  widthCm?: number | null;
  depthCm?: number | null;
  heightCm?: number | null;
  weightGrams?: number | null;
  mediaId?: string | null;
}

/** Varian pada create/update produk. Pada update, varian ber-`id` hanya mengubah field yang dikirim. */
export interface VariantUpsertInput {
  id?: string;
  sku?: string;
  colorId?: string | null;
  price?: number;
  discountPercent?: number | null;
  capitalPrice?: number;
  marketplacePrice?: number | null;
  visibility?: VariantVisibility;
  sortOrder?: number;
  initialStock?: number;
  /** Media library, urut. Pada update: mengganti seluruh gambar media varian. */
  imageMediaIds?: string[];
}

export interface VariantPricing {
  price: number;
  discountPercent: number | null;
  compareAtPrice: number | null;
  capitalPrice: number;
  marketplacePrice: number | null;
}

/** Validasi harga + hitung harga coret (compareAtPrice tidak pernah datang dari client). */
export function resolvePricing(
  current: Omit<VariantPricing, "compareAtPrice"> | null,
  patch: {
    price?: number;
    discountPercent?: number | null;
    capitalPrice?: number;
    marketplacePrice?: number | null;
  },
): VariantPricing {
  const price = patch.price ?? current?.price;
  if (price === undefined) throw new BusinessRuleError("price is required");
  const discountPercent =
    (patch.discountPercent !== undefined ? patch.discountPercent : current?.discountPercent) ??
    null;
  const capitalPrice = patch.capitalPrice ?? current?.capitalPrice ?? 0;
  const marketplacePrice =
    (patch.marketplacePrice !== undefined ? patch.marketplacePrice : current?.marketplacePrice) ??
    null;
  assertValidPrice(price);
  assertValidDiscountPercent(discountPercent);
  assertValidCapitalPrice(capitalPrice);
  assertValidMarketplacePrice(marketplacePrice);
  return {
    price,
    discountPercent: discountPercent ? discountPercent : null,
    compareAtPrice: computeCompareAtPrice(price, discountPercent),
    capitalPrice,
    marketplacePrice,
  };
}

/** Semua media harus gambar `ready`; mengembalikan file-nya menurut id. */
export async function loadReadyImages(
  media: MediaRepository,
  ids: readonly string[],
): Promise<Map<string, MediaFile>> {
  const files = new Map<string, MediaFile>();
  for (const id of new Set(ids)) files.set(id, await assertReadyImage(media, id));
  return files;
}

export async function assertCareInstructionsExist(
  repo: CareInstructionRepository,
  ids: readonly string[],
): Promise<CareInstruction[]> {
  if (ids.length === 0) return [];
  const all = await repo.listAll();
  const byId = new Map(all.map((c) => [c.id, c]));
  return ids.map((id) => {
    const found = byId.get(id);
    if (!found) throw new NotFoundError(`care instruction ${id} not found`);
    return found;
  });
}

export function assertUnique(ids: readonly string[], label: string): void {
  if (new Set(ids).size !== ids.length) throw new BusinessRuleError(`duplicate ${label}`);
}

/** Dimensi produk (weight/width/depth/height) → kolom produk. Hanya field yang dikirim. */
export function productDimensionPatch(
  dim: DimensionInput | undefined,
  flat: {
    weightGrams?: number;
    widthCm?: number | null;
    depthCm?: number | null;
    heightCm?: number | null;
  },
): Partial<NewProduct> {
  const patch: Partial<NewProduct> = {};
  const weight = dim?.weightGrams ?? flat.weightGrams;
  if (weight !== undefined && weight !== null) {
    assertValidWeight(weight);
    patch.weightGrams = weight;
  }
  for (const key of ["widthCm", "depthCm", "heightCm"] as const) {
    const value = dim && key in dim ? dim[key] : flat[key];
    if (value !== undefined) {
      assertValidDimension(value);
      patch[key] = value;
    }
  }
  if (dim && "mediaId" in dim) patch.productDimensionMediaId = dim.mediaId ?? null;
  return patch;
}

export function boxDimensionPatch(dim: DimensionInput | undefined): Partial<NewProduct> {
  const patch: Partial<NewProduct> = {};
  if (!dim) return patch;
  const map = {
    boxWidthCm: dim.widthCm,
    boxDepthCm: dim.depthCm,
    boxHeightCm: dim.heightCm,
  } as const;
  for (const [key, value] of Object.entries(map) as [
    keyof typeof map,
    number | null | undefined,
  ][]) {
    if (value !== undefined) {
      assertValidDimension(value);
      patch[key] = value;
    }
  }
  if (dim.weightGrams !== undefined) {
    if (dim.weightGrams !== null) assertValidWeight(dim.weightGrams);
    patch.boxWeightGrams = dim.weightGrams;
  }
  if ("mediaId" in dim) patch.boxDimensionMediaId = dim.mediaId ?? null;
  return patch;
}

/** Baris product_images dari media library (objectKey, tipe, ukuran disalin dari media). */
export function imageRowsFromMedia(
  ids: IdGenerator,
  productId: string,
  variantId: string | null,
  files: readonly MediaFile[],
): NewProductImage[] {
  return files.map((file, index) => ({
    id: ids.next(),
    productId,
    variantId,
    mediaId: file.id,
    objectKey: file.objectKey,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    altText: file.altText,
    sortOrder: index,
  }));
}

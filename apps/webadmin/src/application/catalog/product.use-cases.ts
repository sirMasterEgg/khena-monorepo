import { validateUploadFiles } from "../../domain/catalog/variant-rules";
import type {
  CreateProductInput,
  ImageUploadInput,
  ProductInfoInput,
  ProductListQuery,
  ProductRepository,
  VariantInput,
  VariantPatchInput,
} from "../ports/product-repository.port";
import { AppError } from "../shared/app-error";

export const listProducts = (repo: ProductRepository, query: ProductListQuery) =>
  repo.list({ ...query, search: query.search?.trim() || undefined });

export const getProduct = (repo: ProductRepository, id: string) => repo.get(id);

const cleanVariant = (variant: VariantInput): VariantInput => ({
  ...variant,
  sku: variant.sku.trim().toUpperCase(),
  colorId: variant.colorId || null,
  compareAtPrice: variant.compareAtPrice ?? null,
});

export const createProduct = (repo: ProductRepository, input: CreateProductInput) =>
  repo.create({
    ...input,
    name: input.name.trim(),
    slug: input.slug?.trim() || undefined,
    baseSku: input.baseSku.trim().toUpperCase(),
    variants: input.variants.map(cleanVariant),
  });

export const updateProduct = (
  repo: ProductRepository,
  id: string,
  input: Partial<ProductInfoInput>,
) =>
  repo.update(id, {
    ...input,
    slug: input.slug?.trim() || undefined,
    baseSku: input.baseSku?.trim().toUpperCase(),
  });

export const deleteProduct = (repo: ProductRepository, id: string) => repo.remove(id);
export const createVariant = (repo: ProductRepository, productId: string, input: VariantInput) =>
  repo.createVariant(productId, cleanVariant(input));
export const updateVariant = (repo: ProductRepository, id: string, input: VariantPatchInput) =>
  repo.updateVariant(id, input);
export const deleteVariant = (repo: ProductRepository, id: string) => repo.removeVariant(id);
export const adjustStock = (
  repo: ProductRepository,
  variantId: string,
  input: { quantity: number; note: string },
) => repo.adjustStock(variantId, { quantity: input.quantity, note: input.note.trim() });
export const listMovements = (
  repo: ProductRepository,
  variantId: string,
  query: { page: number; limit: number },
) => repo.listMovements(variantId, query);

export function uploadImages(repo: ProductRepository, productId: string, input: ImageUploadInput) {
  // Validasi sisi klien (batas backend dicerminkan supaya tidak mengunggah file yang pasti ditolak).
  const problem = validateUploadFiles(input.files);
  if (problem) throw new AppError(422, "VALIDATION_ERROR", problem);
  return repo.uploadImages(productId, input);
}
export const updateImage = (
  repo: ProductRepository,
  id: string,
  input: { altText?: string | null; sortOrder?: number; variantId?: string | null },
) => repo.updateImage(id, input);
export const deleteImage = (repo: ProductRepository, id: string) => repo.removeImage(id);

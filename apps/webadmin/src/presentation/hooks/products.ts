import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  adjustStock,
  createProduct,
  createVariant,
  deleteImage,
  deleteProduct,
  deleteVariant,
  getProduct,
  listMovements,
  listProducts,
  updateImage,
  updateProduct,
  updateVariant,
  uploadImages,
} from "../../application/catalog/product.use-cases";
import type {
  CreateProductInput,
  ImageUploadInput,
  ProductInfoInput,
  ProductListQuery,
  VariantInput,
  VariantPatchInput,
} from "../../application/ports/product-repository.port";
import { container } from "../../container";

export const productKeys = {
  all: ["products"] as const,
  list: (q: ProductListQuery) => ["products", "list", q] as const,
  detail: (id: string) => ["products", "detail", id] as const,
  movements: (variantId: string, page: number) =>
    ["products", "movements", variantId, page] as const,
};

export function useProducts(query: ProductListQuery) {
  return useQuery({
    queryKey: productKeys.list(query),
    queryFn: () => listProducts(container.products, query),
    placeholderData: keepPreviousData,
  });
}

export function useProduct(id: string) {
  return useQuery({
    queryKey: productKeys.detail(id),
    queryFn: () => getProduct(container.products, id),
  });
}

export function useStockMovements(variantId: string | null, page: number) {
  return useQuery({
    queryKey: productKeys.movements(variantId ?? "", page),
    queryFn: () => listMovements(container.products, variantId ?? "", { page, limit: 10 }),
    enabled: variantId !== null,
  });
}

/** Mutation yang mengubah data produk menyegarkan semua query produk (stok, daftar, detail). */
function useProductMutation<TVars, TData>(action: string, fn: (vars: TVars) => Promise<TData>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    meta: { action },
    onSuccess: () => qc.invalidateQueries({ queryKey: productKeys.all }),
  });
}

export const useCreateProduct = () =>
  useProductMutation("catalog.product.create", (input: CreateProductInput) =>
    createProduct(container.products, input),
  );
export const useUpdateProduct = () =>
  useProductMutation(
    "catalog.product.update",
    (v: { id: string; input: Partial<ProductInfoInput> }) =>
      updateProduct(container.products, v.id, v.input),
  );
export const useDeleteProduct = () =>
  useProductMutation("catalog.product.delete", (id: string) =>
    deleteProduct(container.products, id),
  );
export const useCreateVariant = () =>
  useProductMutation("catalog.variant.create", (v: { productId: string; input: VariantInput }) =>
    createVariant(container.products, v.productId, v.input),
  );
export const useUpdateVariant = () =>
  useProductMutation("catalog.variant.update", (v: { id: string; input: VariantPatchInput }) =>
    updateVariant(container.products, v.id, v.input),
  );
export const useDeleteVariant = () =>
  useProductMutation("catalog.variant.delete", (id: string) =>
    deleteVariant(container.products, id),
  );
export const useAdjustStock = () =>
  useProductMutation(
    "catalog.stock.adjust",
    (v: { variantId: string; quantity: number; note: string }) =>
      adjustStock(container.products, v.variantId, { quantity: v.quantity, note: v.note }),
  );
export const useUploadImages = () =>
  useProductMutation(
    "catalog.product_image.upload",
    (v: { productId: string; input: ImageUploadInput }) =>
      uploadImages(container.products, v.productId, v.input),
  );
export const useUpdateImage = () =>
  useProductMutation(
    "catalog.product_image.update",
    (v: {
      id: string;
      input: { altText?: string | null; sortOrder?: number; variantId?: string | null };
    }) => updateImage(container.products, v.id, v.input),
  );
export const useDeleteImage = () =>
  useProductMutation("catalog.product_image.delete", (id: string) =>
    deleteImage(container.products, id),
  );

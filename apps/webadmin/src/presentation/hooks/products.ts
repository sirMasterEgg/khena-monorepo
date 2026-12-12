import type { ProductStatus } from "@khena/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createProduct,
  deleteProduct,
  deleteProducts,
  duplicateProduct,
  exportProducts,
  getProduct,
  getProductStats,
  importProducts,
  listCareInstructions,
  listProducts,
  type ProductFormValues,
  setProductsStatus,
  updateProduct,
} from "../../application/catalog/product.use-cases";
import type {
  DuplicateProductBody,
  ProductListQuery,
} from "../../application/ports/product-repository.port";
import { container } from "../../container";

export const productKeys = {
  all: ["products"] as const,
  list: (q: ProductListQuery) => ["products", "list", q] as const,
  stats: ["products", "stats"] as const,
  detail: (id: string) => ["products", "detail", id] as const,
};

export function useProducts(query: ProductListQuery, enabled = true) {
  return useQuery({
    queryKey: productKeys.list(query),
    queryFn: () => listProducts(container.products, query),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** Angka tile dan badge tab selalu total keseluruhan, bukan hitungan halaman aktif. */
export function useProductStats() {
  return useQuery({
    queryKey: productKeys.stats,
    queryFn: () => getProductStats(container.products),
  });
}

export function useProduct(id: string | undefined) {
  return useQuery({
    queryKey: productKeys.detail(id ?? ""),
    queryFn: () => getProduct(container.products, id as string),
    enabled: Boolean(id),
  });
}

/** Master data checkbox care instructions di form produk. */
export function useCareInstructions() {
  return useQuery({
    queryKey: ["care-instructions"] as const,
    queryFn: () => listCareInstructions(container.careInstructions),
  });
}

export function useCreateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: ProductFormValues) => createProduct(container.products, values),
    meta: { action: "catalog.product.create" },
    onSuccess: () => qc.invalidateQueries({ queryKey: productKeys.all }),
  });
}

export function useUpdateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: ProductFormValues }) =>
      updateProduct(container.products, id, values),
    meta: { action: "catalog.product.update" },
    onSuccess: () => qc.invalidateQueries({ queryKey: productKeys.all }),
  });
}

export function useDuplicateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: DuplicateProductBody }) =>
      duplicateProduct(container.products, id, input),
    meta: { action: "catalog.product.duplicate" },
    onSuccess: () => qc.invalidateQueries({ queryKey: productKeys.all }),
  });
}

export function useDeleteProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteProduct(container.products, id),
    meta: { action: "catalog.product.delete" },
    onSuccess: () => qc.invalidateQueries({ queryKey: productKeys.all }),
  });
}

export function useBulkDeleteProducts() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => deleteProducts(container.products, ids),
    meta: { action: "catalog.product.bulk_delete" },
    onSuccess: () => qc.invalidateQueries({ queryKey: productKeys.all }),
  });
}

export function useBulkProductStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, status }: { ids: string[]; status: ProductStatus }) =>
      setProductsStatus(container.products, ids, status),
    meta: { action: "catalog.product.bulk_update" },
    onSuccess: () => qc.invalidateQueries({ queryKey: productKeys.all }),
  });
}

export function useExportProducts() {
  return useMutation({
    mutationFn: () => exportProducts(container.products),
    meta: { action: "catalog.product.export" },
  });
}

export function useImportProducts() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => importProducts(container.products, file),
    meta: { action: "catalog.product.import" },
    onSuccess: (result) => {
      // Satu invalidate cukup untuk daftar dan statistik: keduanya diawali "products".
      if (result.success > 0) qc.invalidateQueries({ queryKey: productKeys.all });
    },
  });
}

/** Dipicu klik user (bukan render): ambil detail produk untuk memilih varian di editor collection. */
export function useLoadProduct() {
  return useMutation({
    mutationFn: (id: string) => getProduct(container.products, id),
    meta: { action: "catalog.product.load_for_picker" },
  });
}

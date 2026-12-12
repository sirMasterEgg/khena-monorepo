import type { ProductStatus } from "@khena/shared";
import type { CareInstructionRepository } from "../ports/care-instruction-repository.port";
import type {
  DuplicateProductBody,
  ProductListQuery,
  ProductRepository,
} from "../ports/product-repository.port";
import {
  buildCreatePayload,
  buildUpdatePayload,
  type ProductFormValues,
} from "../product/build-product-payload";

export type { ProductFormValues };

/** Pilihan sort di UI lama -> pasangan `sort` + `order` API. */
export const PRODUCT_SORT_OPTIONS = {
  newest: { sort: "createdAt", order: "desc" },
  oldest: { sort: "createdAt", order: "asc" },
  "name-az": { sort: "name", order: "asc" },
  "name-za": { sort: "name", order: "desc" },
} as const;

export const listProducts = (repo: ProductRepository, query: ProductListQuery) =>
  repo.list({ ...query, search: query.search?.trim() || undefined });

export const getProductStats = (repo: ProductRepository) => repo.stats();

export const getProduct = (repo: ProductRepository, id: string) => repo.get(id);

export const createProduct = (repo: ProductRepository, values: ProductFormValues) =>
  repo.create(buildCreatePayload(values));

export const updateProduct = (repo: ProductRepository, id: string, values: ProductFormValues) =>
  repo.update(id, buildUpdatePayload(values));

export const duplicateProduct = (
  repo: ProductRepository,
  id: string,
  input: DuplicateProductBody,
) => repo.duplicate(id, input);

export const deleteProduct = (repo: ProductRepository, id: string) => repo.remove(id);

export interface BulkResult {
  ok: number;
  failed: number;
}

/** Tidak ada endpoint bulk untuk status/hapus: dijalankan berurutan per item lalu dirangkum. */
async function runSequentially(
  ids: string[],
  action: (id: string) => Promise<unknown>,
): Promise<BulkResult> {
  let ok = 0;
  let failed = 0;
  for (const id of ids) {
    try {
      await action(id);
      ok++;
    } catch {
      failed++;
    }
  }
  return { ok, failed };
}

export const deleteProducts = (repo: ProductRepository, ids: string[]) =>
  runSequentially(ids, (id) => repo.remove(id));

/** PATCH parsial: cukup kirim status. */
export const setProductsStatus = (repo: ProductRepository, ids: string[], status: ProductStatus) =>
  runSequentially(ids, (id) => repo.update(id, { status }));

export const exportProducts = (repo: ProductRepository) => repo.exportCsv();

export const importProducts = (repo: ProductRepository, file: File) => repo.importCsv(file);

export const listCareInstructions = (repo: CareInstructionRepository) => repo.list();

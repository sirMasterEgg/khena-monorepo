import type { CollectionStatus } from "@khena/shared";
import type {
  CollectionListQuery,
  CollectionRepository,
} from "../ports/collection-repository.port";
import { buildCollectionPayload, type CollectionFormValues } from "./build-collection-payload";

export type { CollectionFormValues };

/** Pilihan sort di UI lama -> pasangan `sort` + `order` API. */
export const COLLECTION_SORT_OPTIONS = {
  newest: { sort: "createdAt", order: "desc" },
  oldest: { sort: "createdAt", order: "asc" },
  "name-az": { sort: "name", order: "asc" },
} as const;

export const listCollections = (repo: CollectionRepository, query: CollectionListQuery) =>
  repo.list({ ...query, search: query.search?.trim() || undefined });

export const getCollectionStats = (repo: CollectionRepository) => repo.stats();

export const getCollection = (repo: CollectionRepository, id: string) => repo.get(id);

export const createCollection = (repo: CollectionRepository, values: CollectionFormValues) =>
  repo.create(buildCollectionPayload(values));

/** Editor selalu menampilkan daftar lengkap, jadi semua field dikirim (variantIds = replace-all). */
export const updateCollection = (
  repo: CollectionRepository,
  id: string,
  values: CollectionFormValues,
) => repo.update(id, buildCollectionPayload(values));

export const deleteCollection = (repo: CollectionRepository, id: string) => repo.remove(id);

export interface BulkResult {
  ok: number;
  failed: number;
}

/** Tidak ada endpoint bulk: dijalankan berurutan per item lalu dirangkum. */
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

export const deleteCollections = (repo: CollectionRepository, ids: string[]) =>
  runSequentially(ids, (id) => repo.remove(id));

/** PATCH parsial: cukup kirim status. */
export const setCollectionsStatus = (
  repo: CollectionRepository,
  ids: string[],
  status: CollectionStatus,
) => runSequentially(ids, (id) => repo.update(id, { status }));

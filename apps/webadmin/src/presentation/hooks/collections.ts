import type { CollectionStatus } from "@khena/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type CollectionFormValues,
  createCollection,
  deleteCollection,
  deleteCollections,
  getCollection,
  getCollectionStats,
  listCollections,
  setCollectionsStatus,
  updateCollection,
} from "../../application/collection/collection.use-cases";
import type { CollectionListQuery } from "../../application/ports/collection-repository.port";
import { container } from "../../container";

export const collectionKeys = {
  all: ["collections"] as const,
  list: (q: CollectionListQuery) => ["collections", "list", q] as const,
  stats: ["collections", "stats"] as const,
  detail: (id: string) => ["collections", "detail", id] as const,
};

export function useCollections(query: CollectionListQuery, enabled = true) {
  return useQuery({
    queryKey: collectionKeys.list(query),
    queryFn: () => listCollections(container.collections, query),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** Tile statistik selalu angka keseluruhan, bukan hitungan halaman aktif. */
export function useCollectionStats() {
  return useQuery({
    queryKey: collectionKeys.stats,
    queryFn: () => getCollectionStats(container.collections),
  });
}

export function useCollection(id: string | undefined) {
  return useQuery({
    queryKey: collectionKeys.detail(id ?? ""),
    queryFn: () => getCollection(container.collections, id as string),
    enabled: Boolean(id),
  });
}

export function useCreateCollection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: CollectionFormValues) => createCollection(container.collections, values),
    meta: { action: "collection.collection.create" },
    onSuccess: () => qc.invalidateQueries({ queryKey: collectionKeys.all }),
  });
}

export function useUpdateCollection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: CollectionFormValues }) =>
      updateCollection(container.collections, id, values),
    meta: { action: "collection.collection.update" },
    onSuccess: () => qc.invalidateQueries({ queryKey: collectionKeys.all }),
  });
}

export function useDeleteCollection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteCollection(container.collections, id),
    meta: { action: "collection.collection.delete" },
    onSuccess: () => qc.invalidateQueries({ queryKey: collectionKeys.all }),
  });
}

export function useBulkDeleteCollections() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => deleteCollections(container.collections, ids),
    meta: { action: "collection.collection.bulk_delete" },
    onSuccess: () => qc.invalidateQueries({ queryKey: collectionKeys.all }),
  });
}

export function useBulkCollectionStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, status }: { ids: string[]; status: CollectionStatus }) =>
      setCollectionsStatus(container.collections, ids, status),
    meta: { action: "collection.collection.bulk_update" },
    onSuccess: () => qc.invalidateQueries({ queryKey: collectionKeys.all }),
  });
}

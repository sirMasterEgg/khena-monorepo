import type { CollectionDetailDto, CollectionDto } from "@khena/shared";
import type {
  CollectionDetailView,
  CollectionListView,
} from "../../../../application/collection/collection-use-cases";
import type { FileStorage } from "../../../../application/ports/file-storage.port";
import { toMediaFileDto } from "../media/media.mapper";

export function toCollectionDto(
  collection: CollectionListView | CollectionDetailView,
  storage: FileStorage,
): CollectionDto {
  return {
    id: collection.id,
    name: collection.name,
    slug: collection.slug,
    description: collection.description,
    coverImage: collection.coverImage ? toMediaFileDto(collection.coverImage, storage) : null,
    bannerImage: collection.bannerImage ? toMediaFileDto(collection.bannerImage, storage) : null,
    status: collection.status,
    totalProducts: collection.totalProducts,
    createdAt: collection.createdAt.toISOString(),
    createdBy: collection.createdBy,
    updatedAt: collection.updatedAt.toISOString(),
    updatedBy: collection.updatedBy,
  };
}

export function toCollectionDetailDto(
  collection: CollectionDetailView,
  storage: FileStorage,
): CollectionDetailDto {
  return { ...toCollectionDto(collection, storage), items: collection.items };
}

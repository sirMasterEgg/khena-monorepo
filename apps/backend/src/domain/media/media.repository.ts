import type { MediaStatus, MediaType } from "@khena/shared";
import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type { MediaFile } from "./media";

export interface NewMediaFile {
  id: string;
  folderId: string | null;
  name: string;
  originalName: string | null;
  type: MediaType;
  mimeType: string;
  extension: string | null;
  sizeBytes: number;
  objectKey: string;
  width: number | null;
  height: number | null;
  altText: string | null;
  status: MediaStatus;
  uploadId: string | null;
}

export interface MediaListQuery extends PageQuery {
  /** null = root. */
  folderId: string | null;
  type?: MediaType;
  search?: string;
}

export interface MediaRepository {
  findById(id: string): Promise<MediaFile | null>;
  /** Untuk import CSV (URL gambar → media). */
  findByObjectKeys(keys: string[]): Promise<MediaFile[]>;
  /** Hanya file `ready` di folder itu. */
  list(query: MediaListQuery): Promise<Paginated<MediaFile>>;
  create(data: NewMediaFile, actor: Actor): Promise<MediaFile>;
  update(
    id: string,
    patch: Partial<
      Pick<
        NewMediaFile,
        "name" | "altText" | "folderId" | "status" | "sizeBytes" | "uploadId" | "mimeType"
      >
    >,
    actor: Actor,
  ): Promise<MediaFile>;
  softDelete(id: string, actor: Actor): Promise<void>;
  softDeleteInFolders(folderIds: string[], actor: Actor): Promise<void>;
  /** Apakah file dirujuk tabel lain (swatch warna, showcase/gambar produk, cover collection, dimensi). */
  isInUse(id: string): Promise<boolean>;
}

import type {
  FolderDto,
  MediaBrowseDto,
  MediaFileDto,
  MediaType,
  MultipartInitDto,
  MultipartPartDto,
} from "@khena/shared";

/**
 * Sumber byte file untuk upload. `File`/`Blob` adalah tipe DOM, jadi application hanya tahu
 * bentuk minimalnya; adapter infrastructure yang membungkus `File` sungguhan.
 */
export interface UploadSource {
  name: string;
  type: string;
  size: number;
  slice(start: number, end: number): Promise<Uint8Array<ArrayBuffer>>;
}

export interface MediaBrowseQuery {
  type?: MediaType;
  search?: string;
  page: number;
  limit: number;
}

export interface MediaBrowseResult extends MediaBrowseDto {
  totalFiles: number;
  totalPages: number;
}

export interface MediaFileUpdate {
  name?: string;
  altText?: string | null;
  folderId?: string | null;
}

export interface MediaRepository {
  browse(path: string, query: MediaBrowseQuery): Promise<MediaBrowseResult>;
  getFile(id: string): Promise<MediaFileDto>;
  createFolder(input: { name: string; parentPath: string }): Promise<FolderDto>;
  renameFolder(id: string, name: string): Promise<FolderDto>;
  removeFolder(id: string): Promise<void>;
  updateFile(id: string, input: MediaFileUpdate): Promise<MediaFileDto>;
  removeFile(id: string): Promise<void>;
  uploadDirect(source: UploadSource, path: string): Promise<MediaFileDto>;
  multipartInit(source: UploadSource, path: string): Promise<MultipartInitDto>;
  multipartPart(
    mediaId: string,
    partNumber: number,
    bytes: Uint8Array<ArrayBuffer>,
  ): Promise<MultipartPartDto>;
  multipartComplete(mediaId: string, parts: MultipartPartDto[]): Promise<MediaFileDto>;
  multipartAbort(mediaId: string): Promise<void>;
  downloadUrl(id: string): string;
}

import type { MediaStatus, MediaType } from "../enums";
import type { AuditDto } from "./access";

/**
 * Media library. Pemetaan nama lama (khena-backpanel `src/api/media.ts`):
 * name → name, originalName → originalName, mimeType → mimeType, size → sizeBytes,
 * folderId → folderId, url → url (dibentuk dari object key).
 */
export interface FolderDto extends AuditDto {
  id: string;
  name: string;
  parentId: string | null;
  /** Mis. "/products/sofa". */
  path: string;
}

export interface MediaFileDto extends AuditDto {
  id: string;
  folderId: string | null;
  name: string;
  originalName: string | null;
  type: MediaType;
  mimeType: string;
  extension: string | null;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  altText: string | null;
  status: MediaStatus;
  url: string;
  /** Path folder pemilik, mis. "/products/sofa" ("/" untuk root). */
  path: string;
}

export interface BreadcrumbDto {
  id: string;
  name: string;
  path: string;
}

export interface MediaBrowseDto {
  path: string;
  breadcrumb: BreadcrumbDto[];
  folders: FolderDto[];
  files: MediaFileDto[];
}

export interface MultipartInitDto {
  mediaId: string;
  uploadId: string;
  /** Ukuran tiap part dalam byte (10 MB). */
  partSize: number;
}

export interface MultipartPartDto {
  partNumber: number;
  etag: string;
}

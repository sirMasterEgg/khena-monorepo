import type { FolderDto, MediaFileDto } from "@khena/shared";
import type { FileStorage } from "../../../../application/ports/file-storage.port";
import type { Folder, MediaFile } from "../../../../domain/media/media";

export function toFolderDto(folder: Folder): FolderDto {
  return {
    id: folder.id,
    name: folder.name,
    parentId: folder.parentId,
    path: folder.path,
    createdAt: folder.createdAt.toISOString(),
    createdBy: folder.createdBy,
    updatedAt: folder.updatedAt.toISOString(),
    updatedBy: folder.updatedBy,
  };
}

export function toMediaFileDto(file: MediaFile, storage: FileStorage): MediaFileDto {
  return {
    id: file.id,
    folderId: file.folderId,
    name: file.name,
    originalName: file.originalName,
    type: file.type,
    mimeType: file.mimeType,
    extension: file.extension,
    sizeBytes: file.sizeBytes,
    width: file.width,
    height: file.height,
    altText: file.altText,
    status: file.status,
    url: storage.publicUrl(file.objectKey),
    path: file.folderPath,
    createdAt: file.createdAt.toISOString(),
    createdBy: file.createdBy,
    updatedAt: file.updatedAt.toISOString(),
    updatedBy: file.updatedBy,
  };
}

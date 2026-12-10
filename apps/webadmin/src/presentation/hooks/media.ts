import type { MediaType } from "@khena/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  browseMedia,
  createFolder,
  deleteFolder,
  deleteMediaFile,
  type MediaSortOption,
  renameFolder,
  updateMediaFile,
} from "../../application/media/media.use-cases";
import { uploadMediaFile } from "../../application/media/upload-media-file";
import { container } from "../../container";

export const mediaKeys = {
  all: ["media"] as const,
  browse: (path: string, filter: object) => ["media", path, filter] as const,
};

interface BrowseFilter {
  search?: string;
  type?: MediaType;
  sort?: MediaSortOption;
}

export function useMediaBrowse(path: string, filter: BrowseFilter, enabled = true) {
  return useQuery({
    queryKey: mediaKeys.browse(path, filter),
    queryFn: () => browseMedia(container.media, path, filter),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useCreateFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; parentPath: string }) =>
      createFolder(container.media, input),
    meta: { action: "media.folder.create" },
    onSuccess: () => qc.invalidateQueries({ queryKey: mediaKeys.all }),
  });
}

export function useRenameFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      renameFolder(container.media, id, name),
    meta: { action: "media.folder.update" },
    onSuccess: () => qc.invalidateQueries({ queryKey: mediaKeys.all }),
  });
}

export function useDeleteFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteFolder(container.media, id),
    meta: { action: "media.folder.delete" },
    onSuccess: () => qc.invalidateQueries({ queryKey: mediaKeys.all }),
  });
}

export function useUpdateMediaFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, altText }: { id: string; altText: string }) =>
      updateMediaFile(container.media, id, { altText }),
    meta: { action: "media.file.update" },
    onSuccess: () => qc.invalidateQueries({ queryKey: mediaKeys.all }),
  });
}

export function useDeleteMediaFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteMediaFile(container.media, id),
    meta: { action: "media.file.delete" },
    onSuccess: () => qc.invalidateQueries({ queryKey: mediaKeys.all }),
  });
}

/** Upload satu file (langsung atau multipart, dipilih otomatis berdasarkan ukuran). */
export function useUploadMedia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      file,
      path,
      onProgress,
    }: {
      file: File;
      path: string;
      onProgress?: (percent: number) => void;
    }) => uploadMediaFile(container.media, container.toUploadSource(file), path, onProgress),
    meta: { action: "media.file.upload" },
    onSuccess: () => qc.invalidateQueries({ queryKey: mediaKeys.all }),
  });
}

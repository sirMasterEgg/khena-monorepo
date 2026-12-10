import type { MediaType } from "@khena/shared";
import type {
  MediaBrowseResult,
  MediaFileUpdate,
  MediaRepository,
} from "../ports/media-repository.port";

// Use case frontend berupa fungsi tipis (00 §3.3). Nama aksi untuk log ada di meta.action mutation.

export type MediaSortOption = "newest" | "oldest" | "name-az";

export interface MediaBrowseFilter {
  search?: string;
  type?: MediaType;
  sort?: MediaSortOption;
}

const BROWSE_PAGE_LIMIT = 100;

/** Urutkan file di sisi klien: API browse tidak punya parameter sort. */
export function sortMediaFiles<T extends { name: string; createdAt: string }>(
  files: T[],
  sort: MediaSortOption,
): T[] {
  const copy = [...files];
  if (sort === "name-az") return copy.sort((a, b) => a.name.localeCompare(b.name));
  const direction = sort === "oldest" ? 1 : -1;
  return copy.sort((a, b) => direction * a.createdAt.localeCompare(b.createdAt));
}

/**
 * Browse satu folder lengkap dengan semua file-nya (UI lama menampilkan semua file tanpa paginasi),
 * jadi halaman berikutnya diambil sampai habis.
 */
export async function browseMedia(
  repo: MediaRepository,
  path: string,
  filter: MediaBrowseFilter,
): Promise<MediaBrowseResult> {
  const query = {
    type: filter.type,
    search: filter.search?.trim() || undefined,
    limit: BROWSE_PAGE_LIMIT,
  };
  const first = await repo.browse(path, { ...query, page: 1 });
  const files = [...first.files];
  for (let page = 2; page <= first.totalPages; page++) {
    files.push(...(await repo.browse(path, { ...query, page })).files);
  }
  return { ...first, files: sortMediaFiles(files, filter.sort ?? "newest") };
}

export function createFolder(repo: MediaRepository, input: { name: string; parentPath: string }) {
  return repo.createFolder({ ...input, name: input.name.trim() });
}

export function renameFolder(repo: MediaRepository, id: string, name: string) {
  return repo.renameFolder(id, name.trim());
}

export function deleteFolder(repo: MediaRepository, id: string) {
  return repo.removeFolder(id);
}

export function updateMediaFile(repo: MediaRepository, id: string, input: MediaFileUpdate) {
  return repo.updateFile(id, input);
}

export function deleteMediaFile(repo: MediaRepository, id: string) {
  return repo.removeFile(id);
}

export function getMediaDownloadUrl(repo: MediaRepository, id: string) {
  return repo.downloadUrl(id);
}

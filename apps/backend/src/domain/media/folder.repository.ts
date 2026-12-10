import type { Actor } from "../shared/actor";
import type { Folder } from "./media";

export interface NewFolder {
  id: string;
  name: string;
  parentId: string | null;
  path: string;
}

/** Semua query baca hanya mengembalikan baris yang belum di-soft delete. */
export interface FolderRepository {
  findById(id: string): Promise<Folder | null>;
  findByPath(path: string): Promise<Folder | null>;
  /** Sub folder langsung; `parentId` null = root. */
  listChildren(parentId: string | null): Promise<Folder[]>;
  /** Folder ini dan semua turunannya (berdasarkan prefix path). */
  listSubtree(path: string): Promise<Folder[]>;
  create(data: NewFolder, actor: Actor): Promise<Folder>;
  update(
    id: string,
    patch: { name?: string; parentId?: string | null; path?: string },
    actor: Actor,
  ): Promise<Folder>;
  /** Ganti prefix path semua turunan: "/a/b/..." → "/x/b/...". */
  rewriteDescendantPaths(oldPath: string, newPath: string, actor: Actor): Promise<void>;
  softDeleteMany(ids: string[], actor: Actor): Promise<void>;
}

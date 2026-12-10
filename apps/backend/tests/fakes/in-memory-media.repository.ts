import type { FolderRepository, NewFolder } from "../../src/domain/media/folder.repository";
import { type Folder, type MediaFile, ROOT_PATH } from "../../src/domain/media/media";
import type {
  MediaListQuery,
  MediaRepository,
  NewMediaFile,
} from "../../src/domain/media/media.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { NotFoundError } from "../../src/domain/shared/errors";

interface Deletable {
  deletedAt?: Date | null;
}

/** Penyimpanan bersama fake folder + media. `inUse` = id media yang dianggap dirujuk tabel lain. */
export class InMemoryMediaStore {
  folders: (Folder & Deletable)[] = [];
  media: (Omit<MediaFile, "folderPath"> & Deletable)[] = [];
  readonly inUse = new Set<string>();
}

export class InMemoryFolderRepository implements FolderRepository {
  constructor(private readonly store: InMemoryMediaStore) {}

  private get alive() {
    return this.store.folders.filter((folder) => !folder.deletedAt);
  }

  async findById(id: string) {
    return this.alive.find((folder) => folder.id === id) ?? null;
  }

  async findByPath(path: string) {
    return this.alive.find((folder) => folder.path === path) ?? null;
  }

  async listChildren(parentId: string | null) {
    return this.alive
      .filter((folder) => folder.parentId === parentId)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async listSubtree(path: string) {
    return this.alive.filter(
      (folder) => folder.path === path || folder.path.startsWith(`${path}/`),
    );
  }

  async create(data: NewFolder, actor: Actor) {
    const by = actorToAuditString(actor);
    const folder: Folder = {
      ...data,
      createdAt: new Date(),
      createdBy: by,
      updatedAt: new Date(),
      updatedBy: by,
    };
    this.store.folders.push(folder);
    return folder;
  }

  async update(
    id: string,
    patch: { name?: string; parentId?: string | null; path?: string },
    actor: Actor,
  ) {
    const folder = this.alive.find((item) => item.id === id);
    if (!folder) throw new NotFoundError("folder not found");
    Object.assign(folder, patch, { updatedBy: actorToAuditString(actor), updatedAt: new Date() });
    return folder;
  }

  async rewriteDescendantPaths(oldPath: string, newPath: string) {
    for (const folder of this.alive) {
      if (folder.path.startsWith(`${oldPath}/`)) {
        folder.path = newPath + folder.path.slice(oldPath.length);
      }
    }
  }

  async softDeleteMany(ids: string[]) {
    for (const folder of this.alive) if (ids.includes(folder.id)) folder.deletedAt = new Date();
  }
}

export class InMemoryMediaRepository implements MediaRepository {
  constructor(private readonly store: InMemoryMediaStore) {}

  private get alive() {
    return this.store.media.filter((file) => !file.deletedAt);
  }

  private withPath(file: Omit<MediaFile, "folderPath">): MediaFile {
    const folder = this.store.folders.find((item) => item.id === file.folderId);
    return { ...file, folderPath: folder?.path ?? ROOT_PATH };
  }

  async findById(id: string) {
    const file = this.alive.find((item) => item.id === id);
    return file ? this.withPath(file) : null;
  }

  async findByObjectKeys(keys: string[]) {
    return this.alive
      .filter((file) => keys.includes(file.objectKey))
      .map((file) => this.withPath(file));
  }

  async list(query: MediaListQuery) {
    const items = this.alive
      .filter((file) => file.status === "ready" && file.folderId === query.folderId)
      .filter((file) => !query.type || file.type === query.type)
      .filter(
        (file) => !query.search || file.name.toLowerCase().includes(query.search.toLowerCase()),
      );
    const start = (query.page - 1) * query.limit;
    return {
      items: items.slice(start, start + query.limit).map((file) => this.withPath(file)),
      total: items.length,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(data: NewMediaFile, actor: Actor) {
    const by = actorToAuditString(actor);
    const file = {
      ...data,
      createdAt: new Date(),
      createdBy: by,
      updatedAt: new Date(),
      updatedBy: by,
    };
    this.store.media.push(file);
    return this.withPath(file);
  }

  async update(id: string, patch: Parameters<MediaRepository["update"]>[1], actor: Actor) {
    const file = this.alive.find((item) => item.id === id);
    if (!file) throw new NotFoundError("media not found");
    for (const [key, value] of Object.entries(patch)) {
      if (value !== undefined) (file as unknown as Record<string, unknown>)[key] = value;
    }
    file.updatedBy = actorToAuditString(actor);
    return this.withPath(file);
  }

  async softDelete(id: string) {
    const file = this.alive.find((item) => item.id === id);
    if (file) file.deletedAt = new Date();
  }

  async softDeleteInFolders(folderIds: string[]) {
    for (const file of this.alive) {
      if (file.folderId && folderIds.includes(file.folderId)) file.deletedAt = new Date();
    }
  }

  async isInUse(id: string) {
    return this.store.inUse.has(id);
  }
}

import type { FolderRepository } from "../../domain/media/folder.repository";
import {
  assertValidFolderName,
  type Folder,
  joinPath,
  normalizePath,
  ROOT_PATH,
} from "../../domain/media/media";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";
import type { IdGenerator } from "../ports/id-generator.port";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

/** Folder dari path; root → null. Path non-root yang tidak ada → NotFoundError. */
export async function resolveFolder(
  folders: FolderRepository,
  path: string,
): Promise<Folder | null> {
  const normalized = normalizePath(path);
  if (normalized === ROOT_PATH) return null;
  const folder = await folders.findByPath(normalized);
  if (!folder) throw new NotFoundError("folder not found");
  return folder;
}

export interface CreateFolderInput {
  name: string;
  parentPath: string;
}

export class CreateFolderUseCase implements UseCase<CreateFolderInput, Folder> {
  readonly name = "media.folder.create";

  constructor(private readonly deps: { folders: FolderRepository; ids: IdGenerator }) {}

  async execute(input: CreateFolderInput, ctx: ActionContext): Promise<Folder> {
    const name = assertValidFolderName(input.name);
    const parent = await resolveFolder(this.deps.folders, input.parentPath);
    const path = joinPath(parent?.path ?? ROOT_PATH, name);
    if (await this.deps.folders.findByPath(path)) throw new ConflictError("folder already exists");
    return this.deps.folders.create(
      { id: this.deps.ids.next(), name, parentId: parent?.id ?? null, path },
      ctx.actor,
    );
  }
}

export interface UpdateFolderInput {
  id: string;
  name?: string;
  parentId?: string | null;
}

export class UpdateFolderUseCase implements UseCase<UpdateFolderInput, Folder> {
  readonly name = "media.folder.update";

  constructor(private readonly deps: { folders: FolderRepository; uow: UnitOfWork }) {}

  async execute(input: UpdateFolderInput, ctx: ActionContext): Promise<Folder> {
    const folder = await this.deps.folders.findById(input.id);
    if (!folder) throw new NotFoundError("folder not found");

    const name = input.name === undefined ? folder.name : assertValidFolderName(input.name);
    let parentId = folder.parentId;
    let parentPath = folder.path.slice(0, folder.path.length - folder.name.length - 1) || ROOT_PATH;
    if (input.parentId !== undefined) {
      if (input.parentId === null) {
        parentId = null;
        parentPath = ROOT_PATH;
      } else {
        const parent = await this.deps.folders.findById(input.parentId);
        if (!parent) throw new NotFoundError("folder not found");
        if (parent.path === folder.path || parent.path.startsWith(`${folder.path}/`)) {
          throw new BusinessRuleError("cannot move folder into itself");
        }
        parentId = parent.id;
        parentPath = parent.path;
      }
    }
    const oldPath = folder.path;
    const newPath = joinPath(parentPath, name);
    if (newPath === oldPath) return folder;
    if (await this.deps.folders.findByPath(newPath)) {
      throw new ConflictError("folder already exists");
    }
    return this.deps.uow.run(async (repos) => {
      const updated = await repos.folders.update(
        folder.id,
        { name, parentId, path: newPath },
        ctx.actor,
      );
      await repos.folders.rewriteDescendantPaths(oldPath, newPath, ctx.actor);
      return updated;
    });
  }
}

export class DeleteFolderUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "media.folder.delete";

  constructor(private readonly deps: { folders: FolderRepository; uow: UnitOfWork }) {}

  async execute(input: { id: string }, ctx: ActionContext): Promise<{ id: string }> {
    const folder = await this.deps.folders.findById(input.id);
    if (!folder) throw new NotFoundError("folder not found");
    const subtree = await this.deps.folders.listSubtree(folder.path);
    const ids = subtree.map((item) => item.id);
    // Objek storage tidak dihapus (sama dengan gambar produk): hanya baris yang di-soft delete.
    await this.deps.uow.run(async (repos) => {
      await repos.media.softDeleteInFolders(ids, ctx.actor);
      await repos.folders.softDeleteMany(ids, ctx.actor);
    });
    return { id: folder.id };
  }
}

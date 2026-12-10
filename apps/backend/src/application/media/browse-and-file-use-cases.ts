import type { MediaType } from "@khena/shared";
import type { FolderRepository } from "../../domain/media/folder.repository";
import { type Folder, type MediaFile, normalizePath, ROOT_PATH } from "../../domain/media/media";
import type { MediaRepository } from "../../domain/media/media.repository";
import { ConflictError, NotFoundError } from "../../domain/shared/errors";
import type { Paginated } from "../../domain/shared/pagination";
import type { FileStorage, StoredObject } from "../ports/file-storage.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { resolveFolder } from "./folder-use-cases";

export interface BrowseInput {
  path: string;
  type?: MediaType;
  search?: string;
  page: number;
  limit: number;
}

export interface BrowseResult {
  path: string;
  breadcrumb: { id: string; name: string; path: string }[];
  folders: Folder[];
  files: Paginated<MediaFile>;
}

export class BrowseMediaUseCase implements UseCase<BrowseInput, BrowseResult> {
  readonly name = "media.browse";

  constructor(private readonly deps: { folders: FolderRepository; media: MediaRepository }) {}

  async execute(input: BrowseInput): Promise<BrowseResult> {
    const path = normalizePath(input.path);
    const folder = await resolveFolder(this.deps.folders, path);
    const [folders, files] = await Promise.all([
      this.deps.folders.listChildren(folder?.id ?? null),
      this.deps.media.list({
        folderId: folder?.id ?? null,
        type: input.type,
        search: input.search?.trim() || undefined,
        page: input.page,
        limit: input.limit,
      }),
    ]);
    const breadcrumb: BrowseResult["breadcrumb"] = [];
    if (path !== ROOT_PATH) {
      let current = "";
      for (const segment of path.slice(1).split("/")) {
        current += `/${segment}`;
        const part = await this.deps.folders.findByPath(current);
        if (part) breadcrumb.push({ id: part.id, name: part.name, path: part.path });
      }
    }
    return { path, breadcrumb, folders, files };
  }
}

async function loadReady(media: MediaRepository, id: string): Promise<MediaFile> {
  const file = await media.findById(id);
  if (!file || file.status !== "ready") throw new NotFoundError("media not found");
  return file;
}

export class GetMediaFileUseCase implements UseCase<{ id: string }, MediaFile> {
  readonly name = "media.file.get";
  constructor(private readonly deps: { media: MediaRepository }) {}
  execute(input: { id: string }) {
    return loadReady(this.deps.media, input.id);
  }
}

export class DownloadMediaFileUseCase
  implements UseCase<{ id: string }, { file: MediaFile; object: StoredObject }>
{
  readonly name = "media.file.download";
  constructor(private readonly deps: { media: MediaRepository; storage: FileStorage }) {}
  async execute(input: { id: string }) {
    const file = await loadReady(this.deps.media, input.id);
    return { file, object: await this.deps.storage.get(file.objectKey) };
  }
}

export interface UpdateMediaFileInput {
  id: string;
  name?: string;
  altText?: string | null;
  folderId?: string | null;
}

export class UpdateMediaFileUseCase implements UseCase<UpdateMediaFileInput, MediaFile> {
  readonly name = "media.file.update";
  constructor(private readonly deps: { media: MediaRepository; folders: FolderRepository }) {}

  async execute(input: UpdateMediaFileInput, ctx: ActionContext): Promise<MediaFile> {
    const file = await loadReady(this.deps.media, input.id);
    if (input.folderId) {
      if (!(await this.deps.folders.findById(input.folderId))) {
        throw new NotFoundError("folder not found");
      }
    }
    const alt = input.altText === undefined ? undefined : input.altText?.trim() || null;
    return this.deps.media.update(
      file.id,
      {
        name: input.name?.trim() || undefined,
        altText: alt,
        folderId: input.folderId,
      },
      ctx.actor,
    );
  }
}

export class DeleteMediaFileUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "media.file.delete";
  constructor(private readonly deps: { media: MediaRepository }) {}

  async execute(input: { id: string }, ctx: ActionContext) {
    const file = await loadReady(this.deps.media, input.id);
    if (await this.deps.media.isInUse(file.id)) throw new ConflictError("media is in use");
    await this.deps.media.softDelete(file.id, ctx.actor);
    return { id: file.id };
  }
}

import { and, asc, eq, inArray, isNull, like, or, sql } from "drizzle-orm";
import type { FolderRepository, NewFolder } from "../../../domain/media/folder.repository";
import type { Folder } from "../../../domain/media/media";
import type { Actor } from "../../../domain/shared/actor";
import { NotFoundError } from "../../../domain/shared/errors";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { escapeLike, notDeleted } from "../query-helpers";
import { folders } from "../schema";

type Row = typeof folders.$inferSelect;

function toFolder(row: Row): Folder {
  return {
    id: row.id,
    name: row.name,
    parentId: row.parentId,
    path: row.path,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
}

export class DrizzleFolderRepository implements FolderRepository {
  constructor(private readonly db: DbExecutor) {}

  async findById(id: string) {
    const [row] = await this.db
      .select()
      .from(folders)
      .where(and(eq(folders.id, id), notDeleted(folders)))
      .limit(1);
    return row ? toFolder(row) : null;
  }

  async findByPath(path: string) {
    const [row] = await this.db
      .select()
      .from(folders)
      .where(and(eq(folders.path, path), notDeleted(folders)))
      .limit(1);
    return row ? toFolder(row) : null;
  }

  async listChildren(parentId: string | null) {
    const rows = await this.db
      .select()
      .from(folders)
      .where(
        and(
          notDeleted(folders),
          parentId === null ? isNull(folders.parentId) : eq(folders.parentId, parentId),
        ),
      )
      .orderBy(asc(folders.name), asc(folders.id));
    return rows.map(toFolder);
  }

  async listSubtree(path: string) {
    const rows = await this.db
      .select()
      .from(folders)
      .where(
        and(
          notDeleted(folders),
          or(eq(folders.path, path), like(folders.path, `${escapeLike(path)}/%`)),
        ),
      )
      .orderBy(asc(folders.path));
    return rows.map(toFolder);
  }

  async create(data: NewFolder, actor: Actor) {
    const [row] = await this.db
      .insert(folders)
      .values({ ...data, ...auditInsert(actor) })
      .returning();
    if (!row) throw new Error("insert folder returned no row");
    return toFolder(row);
  }

  async update(
    id: string,
    patch: { name?: string; parentId?: string | null; path?: string },
    actor: Actor,
  ) {
    const [row] = await this.db
      .update(folders)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(folders.id, id), notDeleted(folders)))
      .returning();
    if (!row) throw new NotFoundError("folder not found");
    return toFolder(row);
  }

  async rewriteDescendantPaths(oldPath: string, newPath: string, actor: Actor) {
    await this.db
      .update(folders)
      .set({
        path: sql`${newPath} || substr(${folders.path}, ${oldPath.length + 1})`,
        ...auditUpdate(actor),
      })
      .where(and(notDeleted(folders), like(folders.path, `${escapeLike(oldPath)}/%`)));
  }

  async softDeleteMany(ids: string[], actor: Actor) {
    if (ids.length === 0) return;
    await this.db
      .update(folders)
      .set(auditDelete(actor))
      .where(and(inArray(folders.id, ids), notDeleted(folders)));
  }
}

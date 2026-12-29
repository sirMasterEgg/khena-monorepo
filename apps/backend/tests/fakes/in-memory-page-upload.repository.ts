import type { PageUploadFile } from "../../src/domain/cms/page-upload";
import type {
  NewPageUpload,
  PageUploadRepository,
} from "../../src/domain/cms/page-upload.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { NotFoundError } from "../../src/domain/shared/errors";

export class InMemoryPageUploadRepository implements PageUploadRepository {
  readonly rows: (PageUploadFile & { deleted: boolean })[] = [];

  async findById(id: string) {
    return this.rows.find((row) => row.id === id && !row.deleted) ?? null;
  }

  async create(data: NewPageUpload, actor: Actor) {
    const by = actorToAuditString(actor);
    const at = new Date("2026-12-01T00:00:00.000Z");
    const row = {
      ...data,
      status: "pending" as const,
      deleted: false,
      createdAt: at,
      createdBy: by,
      updatedAt: at,
      updatedBy: by,
    };
    this.rows.push(row);
    return row;
  }

  async markReady(id: string, sizeBytes: number, actor: Actor) {
    const row = this.rows.find((item) => item.id === id && !item.deleted);
    if (!row) throw new NotFoundError("upload not found");
    Object.assign(row, { status: "ready", sizeBytes, updatedBy: actorToAuditString(actor) });
    return row;
  }

  async softDelete(id: string) {
    const row = this.rows.find((item) => item.id === id);
    if (row) row.deleted = true;
  }
}

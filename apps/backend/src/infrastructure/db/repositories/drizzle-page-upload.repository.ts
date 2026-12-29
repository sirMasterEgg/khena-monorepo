import { and, eq } from "drizzle-orm";
import type { PageUploadFile } from "../../../domain/cms/page-upload";
import type {
  NewPageUpload,
  PageUploadRepository,
} from "../../../domain/cms/page-upload.repository";
import type { Actor } from "../../../domain/shared/actor";
import { NotFoundError } from "../../../domain/shared/errors";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { notDeleted } from "../query-helpers";
import { pageUploads } from "../schema";

export class DrizzlePageUploadRepository implements PageUploadRepository {
  constructor(private readonly db: DbExecutor) {}

  async findById(id: string): Promise<PageUploadFile | null> {
    const [row] = await this.db
      .select()
      .from(pageUploads)
      .where(and(eq(pageUploads.id, id), notDeleted(pageUploads)))
      .limit(1);
    return row ?? null;
  }

  async create(data: NewPageUpload, actor: Actor): Promise<PageUploadFile> {
    const [row] = await this.db
      .insert(pageUploads)
      .values({ ...data, status: "pending", ...auditInsert(actor) })
      .returning();
    if (!row) throw new Error("insert page upload returned no row");
    return row;
  }

  async markReady(id: string, sizeBytes: number, actor: Actor): Promise<PageUploadFile> {
    const [row] = await this.db
      .update(pageUploads)
      .set({ status: "ready", sizeBytes, ...auditUpdate(actor) })
      .where(and(eq(pageUploads.id, id), notDeleted(pageUploads)))
      .returning();
    if (!row) throw new NotFoundError("upload not found");
    return row;
  }

  async softDelete(id: string, actor: Actor): Promise<void> {
    await this.db
      .update(pageUploads)
      .set(auditDelete(actor))
      .where(and(eq(pageUploads.id, id), notDeleted(pageUploads)));
  }
}

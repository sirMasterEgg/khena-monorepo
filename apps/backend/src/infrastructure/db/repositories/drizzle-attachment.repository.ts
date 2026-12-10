import { and, eq } from "drizzle-orm";
import type { AttachmentRepository, NewAttachment } from "../../../domain/career/career.repository";
import type { Actor } from "../../../domain/shared/actor";
import { auditDelete, auditInsert } from "../audit";
import type { DbExecutor } from "../executor";
import { notDeleted } from "../query-helpers";
import { attachments } from "../schema";

export class DrizzleAttachmentRepository implements AttachmentRepository {
  constructor(private readonly db: DbExecutor) {}

  async create(data: NewAttachment, actor: Actor) {
    await this.db.insert(attachments).values({ ...data, ...auditInsert(actor) });
    return { ...data };
  }

  async softDelete(id: string, actor: Actor) {
    await this.db
      .update(attachments)
      .set(auditDelete(actor))
      .where(and(eq(attachments.id, id), notDeleted(attachments)));
  }
}

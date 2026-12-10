import { and, desc, eq, ilike, isNotNull, isNull, or } from "drizzle-orm";
import type { Inquiry } from "../../../domain/inquiry/inquiry";
import type {
  InquiryFilter,
  InquiryPatch,
  InquiryRepository,
  NewInquiry,
} from "../../../domain/inquiry/inquiry.repository";
import type { Actor } from "../../../domain/shared/actor";
import { offsetOf, type Paginated } from "../../../domain/shared/pagination";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, escapeLike, notDeleted } from "../query-helpers";
import { attachments, inquiries } from "../schema";

export class DrizzleInquiryRepository implements InquiryRepository {
  constructor(private readonly db: DbExecutor) {}

  private base() {
    return this.db
      .select({
        inquiry: inquiries,
        attachmentId: attachments.id,
        attachmentObjectKey: attachments.objectKey,
        attachmentOriginalName: attachments.originalName,
        attachmentMimeType: attachments.mimeType,
        attachmentSizeBytes: attachments.sizeBytes,
      })
      .from(inquiries)
      .leftJoin(
        attachments,
        and(eq(inquiries.attachmentId, attachments.id), isNull(attachments.deletedAt)),
      );
  }

  async findById(id: string) {
    const [row] = await this.base()
      .where(and(eq(inquiries.id, id), notDeleted(inquiries)))
      .limit(1);
    return row ? toInquiry(row) : null;
  }

  async list(filter: InquiryFilter): Promise<Paginated<Inquiry>> {
    const pattern = filter.search ? `%${escapeLike(filter.search)}%` : null;
    const where = and(
      notDeleted(inquiries),
      filter.read === undefined
        ? undefined
        : filter.read
          ? isNotNull(inquiries.readAt)
          : isNull(inquiries.readAt),
      filter.starred === undefined
        ? undefined
        : filter.starred
          ? isNotNull(inquiries.starredAt)
          : isNull(inquiries.starredAt),
      filter.replied === undefined
        ? undefined
        : filter.replied
          ? isNotNull(inquiries.repliedAt)
          : isNull(inquiries.repliedAt),
      pattern
        ? or(
            ilike(inquiries.name, pattern),
            ilike(inquiries.email, pattern),
            ilike(inquiries.subject, pattern),
          )
        : undefined,
    );
    const [rows, [counted]] = await Promise.all([
      this.base()
        .where(where)
        .orderBy(desc(inquiries.createdAt), desc(inquiries.id))
        .limit(filter.limit)
        .offset(offsetOf(filter)),
      this.db.select({ total: countAll }).from(inquiries).where(where),
    ]);
    return {
      items: rows.map(toInquiry),
      total: counted?.total ?? 0,
      page: filter.page,
      limit: filter.limit,
    };
  }

  async countUnread() {
    const [row] = await this.db
      .select({ total: countAll })
      .from(inquiries)
      .where(and(notDeleted(inquiries), isNull(inquiries.readAt)));
    return row?.total ?? 0;
  }

  async create(data: NewInquiry, actor: Actor) {
    await this.db.insert(inquiries).values({ ...data, ...auditInsert(actor) });
  }

  async update(id: string, patch: InquiryPatch, actor: Actor) {
    await this.db
      .update(inquiries)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(inquiries.id, id), notDeleted(inquiries)));
    const updated = await this.findById(id);
    if (!updated) throw new Error("update inquiry returned no row");
    return updated;
  }

  async softDelete(id: string, actor: Actor) {
    await this.db
      .update(inquiries)
      .set(auditDelete(actor))
      .where(and(eq(inquiries.id, id), notDeleted(inquiries)));
  }
}

type Row = Awaited<ReturnType<ReturnType<DrizzleInquiryRepository["base"]>["limit"]>>[number];

function toInquiry(row: Row): Inquiry {
  const { inquiry } = row;
  return {
    id: inquiry.id,
    name: inquiry.name,
    email: inquiry.email,
    phone: inquiry.phone,
    subject: inquiry.subject,
    message: inquiry.message,
    attachment:
      row.attachmentId && row.attachmentObjectKey
        ? {
            id: row.attachmentId,
            objectKey: row.attachmentObjectKey,
            originalName: row.attachmentOriginalName ?? "file",
            mimeType: row.attachmentMimeType ?? "application/octet-stream",
            sizeBytes: row.attachmentSizeBytes ?? 0,
          }
        : null,
    readAt: inquiry.readAt,
    starredAt: inquiry.starredAt,
    repliedAt: inquiry.repliedAt,
    createdAt: inquiry.createdAt,
  };
}

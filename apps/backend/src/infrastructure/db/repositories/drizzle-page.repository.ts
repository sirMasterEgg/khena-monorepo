import { and, asc, eq } from "drizzle-orm";
import type { Page } from "../../../domain/cms/page";
import type {
  NewPage,
  PageFilter,
  PagePatch,
  PageRepository,
} from "../../../domain/cms/page.repository";
import type { Actor } from "../../../domain/shared/actor";
import { NotFoundError } from "../../../domain/shared/errors";
import { auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { notDeleted } from "../query-helpers";
import { pages } from "../schema";

function toPage(row: typeof pages.$inferSelect): Page {
  return {
    id: row.id,
    page: row.page,
    section: row.section,
    status: row.status,
    data: row.data,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
}

export class DrizzlePageRepository implements PageRepository {
  constructor(private readonly db: DbExecutor) {}

  async findById(id: string) {
    const [row] = await this.db
      .select()
      .from(pages)
      .where(and(eq(pages.id, id), notDeleted(pages)))
      .limit(1);
    return row ? toPage(row) : null;
  }

  async findByPageSection(page: string, section: string) {
    const [row] = await this.db
      .select()
      .from(pages)
      .where(and(eq(pages.page, page), eq(pages.section, section), notDeleted(pages)))
      .limit(1);
    return row ? toPage(row) : null;
  }

  async list(filter: PageFilter) {
    const rows = await this.db
      .select()
      .from(pages)
      .where(
        and(
          notDeleted(pages),
          filter.page ? eq(pages.page, filter.page) : undefined,
          filter.section ? eq(pages.section, filter.section) : undefined,
          filter.status ? eq(pages.status, filter.status) : undefined,
        ),
      )
      .orderBy(asc(pages.page), asc(pages.section));
    return rows.map(toPage);
  }

  async create(data: NewPage, actor: Actor) {
    const [row] = await this.db
      .insert(pages)
      .values({ ...data, ...auditInsert(actor) })
      .returning();
    if (!row) throw new Error("insert page returned no row");
    return toPage(row);
  }

  async update(id: string, patch: PagePatch, actor: Actor) {
    const [row] = await this.db
      .update(pages)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(pages.id, id), notDeleted(pages)))
      .returning();
    if (!row) throw new NotFoundError("page not found");
    return toPage(row);
  }
}

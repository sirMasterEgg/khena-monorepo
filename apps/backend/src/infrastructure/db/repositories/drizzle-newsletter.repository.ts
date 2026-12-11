import { and, desc, eq, ilike, sql } from "drizzle-orm";
import { type NewsletterSubscriber, normalizeEmail } from "../../../domain/inquiry/inquiry";
import type {
  NewNewsletterSubscriber,
  NewsletterRepository,
} from "../../../domain/inquiry/inquiry.repository";
import type { Actor } from "../../../domain/shared/actor";
import { offsetOf, type PageQuery, type Paginated } from "../../../domain/shared/pagination";
import { auditDelete, auditInsert } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, escapeLike, notDeleted } from "../query-helpers";
import { newsletterSubscribers } from "../schema";

function toSubscriber(row: typeof newsletterSubscribers.$inferSelect): NewsletterSubscriber {
  return { id: row.id, email: row.email, source: row.source, createdAt: row.createdAt };
}

export class DrizzleNewsletterRepository implements NewsletterRepository {
  constructor(private readonly db: DbExecutor) {}

  async findById(id: string) {
    const [row] = await this.db
      .select()
      .from(newsletterSubscribers)
      .where(and(eq(newsletterSubscribers.id, id), notDeleted(newsletterSubscribers)))
      .limit(1);
    return row ? toSubscriber(row) : null;
  }

  async list(query: PageQuery & { search?: string }): Promise<Paginated<NewsletterSubscriber>> {
    const where = and(
      notDeleted(newsletterSubscribers),
      query.search
        ? ilike(newsletterSubscribers.email, `%${escapeLike(query.search)}%`)
        : undefined,
    );
    const [rows, [counted]] = await Promise.all([
      this.db
        .select()
        .from(newsletterSubscribers)
        .where(where)
        .orderBy(desc(newsletterSubscribers.createdAt), desc(newsletterSubscribers.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(newsletterSubscribers).where(where),
    ]);
    return {
      items: rows.map(toSubscriber),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async createIfAbsent(data: NewNewsletterSubscriber, actor: Actor) {
    const inserted = await this.db
      .insert(newsletterSubscribers)
      .values({ ...data, ...auditInsert(actor) })
      .onConflictDoNothing({
        target: newsletterSubscribers.email,
        where: sql`${newsletterSubscribers.deletedAt} is null`,
      })
      .returning({ id: newsletterSubscribers.id });
    return inserted.length > 0;
  }

  async isSubscribed(email: string) {
    const [row] = await this.db
      .select({ id: newsletterSubscribers.id })
      .from(newsletterSubscribers)
      .where(
        and(
          eq(newsletterSubscribers.email, normalizeEmail(email)),
          notDeleted(newsletterSubscribers),
        ),
      )
      .limit(1);
    return row !== undefined;
  }

  async softDelete(id: string, actor: Actor) {
    await this.db
      .update(newsletterSubscribers)
      .set(auditDelete(actor))
      .where(and(eq(newsletterSubscribers.id, id), notDeleted(newsletterSubscribers)));
  }
}

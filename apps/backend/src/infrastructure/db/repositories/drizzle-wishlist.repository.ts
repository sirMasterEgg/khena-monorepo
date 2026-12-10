import { and, desc, eq } from "drizzle-orm";
import type { Actor } from "../../../domain/shared/actor";
import { offsetOf, type PageQuery, type Paginated } from "../../../domain/shared/pagination";
import type {
  NewWishlistEntry,
  WishlistEntry,
  WishlistRepository,
} from "../../../domain/wishlist/wishlist.repository";
import { auditDelete, auditInsert } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, notDeleted } from "../query-helpers";
import { wishlists } from "../schema";

export class DrizzleWishlistRepository implements WishlistRepository {
  constructor(private readonly db: DbExecutor) {}

  async addIfAbsent(data: NewWishlistEntry, actor: Actor): Promise<boolean> {
    // Tanpa target: berlaku untuk unique index parsial (hanya baris yang belum dihapus).
    const inserted = await this.db
      .insert(wishlists)
      .values({ ...data, ...auditInsert(actor) })
      .onConflictDoNothing()
      .returning({ id: wishlists.id });
    return inserted.length > 0;
  }

  async listByUser(userId: string, query: PageQuery): Promise<Paginated<WishlistEntry>> {
    const where = and(eq(wishlists.userId, userId), notDeleted(wishlists));
    const [rows, [counted]] = await Promise.all([
      this.db
        .select({
          id: wishlists.id,
          productId: wishlists.productId,
          createdAt: wishlists.createdAt,
        })
        .from(wishlists)
        .where(where)
        .orderBy(desc(wishlists.createdAt), desc(wishlists.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(wishlists).where(where),
    ]);
    return { items: rows, total: counted?.total ?? 0, page: query.page, limit: query.limit };
  }

  async softDelete(userId: string, productId: string, actor: Actor): Promise<boolean> {
    const deleted = await this.db
      .update(wishlists)
      .set(auditDelete(actor))
      .where(
        and(
          eq(wishlists.userId, userId),
          eq(wishlists.productId, productId),
          notDeleted(wishlists),
        ),
      )
      .returning({ id: wishlists.id });
    return deleted.length > 0;
  }
}

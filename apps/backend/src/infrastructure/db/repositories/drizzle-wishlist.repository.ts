import { and, desc, eq } from "drizzle-orm";
import type { Actor } from "../../../domain/shared/actor";
import type {
  NewWishlistEntry,
  WishlistEntry,
  WishlistRepository,
} from "../../../domain/wishlist/wishlist.repository";
import { auditDelete, auditInsert } from "../audit";
import type { DbExecutor } from "../executor";
import { notDeleted } from "../query-helpers";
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

  async listAllByUser(userId: string): Promise<WishlistEntry[]> {
    return this.db
      .select({ id: wishlists.id, productId: wishlists.productId, createdAt: wishlists.createdAt })
      .from(wishlists)
      .where(and(eq(wishlists.userId, userId), notDeleted(wishlists)))
      .orderBy(desc(wishlists.createdAt), desc(wishlists.id));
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

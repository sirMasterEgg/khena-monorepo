import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { offsetOf, type PageQuery, type Paginated } from "../../src/domain/shared/pagination";
import type {
  NewWishlistEntry,
  WishlistEntry,
  WishlistRepository,
} from "../../src/domain/wishlist/wishlist.repository";

export interface StoredWishlist extends WishlistEntry {
  userId: string;
  createdBy: string;
  deletedBy: string | null;
}

export class InMemoryWishlistRepository implements WishlistRepository {
  readonly rows: StoredWishlist[] = [];
  private tick = Date.parse("2026-12-01T00:00:00.000Z");

  async addIfAbsent(data: NewWishlistEntry, actor: Actor): Promise<boolean> {
    const exists = this.rows.some(
      (r) => r.userId === data.userId && r.productId === data.productId && r.deletedBy === null,
    );
    if (exists) return false;
    this.tick += 1;
    this.rows.push({
      id: data.id,
      userId: data.userId,
      productId: data.productId,
      createdAt: new Date(this.tick),
      createdBy: actorToAuditString(actor),
      deletedBy: null,
    });
    return true;
  }

  async listByUser(userId: string, query: PageQuery): Promise<Paginated<WishlistEntry>> {
    const mine = this.rows
      .filter((r) => r.userId === userId && r.deletedBy === null)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const offset = offsetOf(query);
    return {
      items: mine
        .slice(offset, offset + query.limit)
        .map((r) => ({ id: r.id, productId: r.productId, createdAt: r.createdAt })),
      total: mine.length,
      page: query.page,
      limit: query.limit,
    };
  }

  async softDelete(userId: string, productId: string, actor: Actor): Promise<boolean> {
    const row = this.rows.find(
      (r) => r.userId === userId && r.productId === productId && r.deletedBy === null,
    );
    if (!row) return false;
    row.deletedBy = actorToAuditString(actor);
    return true;
  }
}

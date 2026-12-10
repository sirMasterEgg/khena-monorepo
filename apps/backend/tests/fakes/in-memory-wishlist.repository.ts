import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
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

  async listAllByUser(userId: string): Promise<WishlistEntry[]> {
    return this.rows
      .filter((r) => r.userId === userId && r.deletedBy === null)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((r) => ({ id: r.id, productId: r.productId, createdAt: r.createdAt }));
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

import {
  type Discount,
  type EntityTarget,
  resolveDiscountStatus,
} from "../../src/domain/discount/discount";
import type {
  DiscountListQuery,
  DiscountPatch,
  DiscountRepository,
  DiscountStats,
  DiscountWithUsed,
  NewDiscount,
} from "../../src/domain/discount/discount.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { offsetOf, type Paginated } from "../../src/domain/shared/pagination";
import type { InMemoryCatalogStore } from "./in-memory-catalog-store";
import type { InMemoryCustomerRepository } from "./in-memory-customer.repository";
import type { InMemoryOrderRepository } from "./in-memory-order.repository";

interface StoredDiscount extends Discount {
  deletedBy: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export class InMemoryDiscountRepository implements DiscountRepository {
  readonly rows: StoredDiscount[] = [];
  /** Kode yang dikunci lewat findByCodeForUpdate (untuk assertion). */
  readonly locked: string[] = [];
  private tick = Date.parse("2026-12-01T00:00:00.000Z");

  constructor(
    private readonly catalog: InMemoryCatalogStore,
    private readonly customers: InMemoryCustomerRepository,
    private readonly orders: InMemoryOrderRepository,
  ) {}

  private now() {
    this.tick += 1;
    return new Date(this.tick);
  }

  private active() {
    return this.rows.filter((r) => r.deletedBy === null);
  }

  private view(row: StoredDiscount): Discount {
    const { deletedBy: _deleted, ...rest } = row;
    return rest;
  }

  /** Helper test: diskon tanpa melewati use case. */
  seed(data: Partial<Discount> & { code: string }): Discount {
    const at = this.now();
    const row: StoredDiscount = {
      id: `disc-${this.rows.length + 1}`,
      startDate: new Date("2026-01-01T00:00:00.000Z"),
      endDate: new Date("2027-12-31T00:00:00.000Z"),
      usageLimit: null,
      status: "active",
      discountType: "percentage",
      discountValue: 10,
      appliesToType: "all_products",
      appliesToId: null,
      createdAt: at,
      createdBy: "system",
      updatedAt: at,
      updatedBy: "system",
      deletedBy: null,
      ...data,
    };
    this.rows.push(row);
    return this.view(row);
  }

  async findById(id: string) {
    const row = this.active().find((r) => r.id === id);
    return row ? this.view(row) : null;
  }

  async findByCode(code: string, exceptId?: string) {
    const row = this.active().find((r) => r.code === code && r.id !== exceptId);
    return row ? this.view(row) : null;
  }

  async findByCodeForUpdate(code: string) {
    this.locked.push(code);
    return this.findByCode(code);
  }

  async countUsage(discountId: string) {
    return this.orders.orders.filter((o) => o.discountId === discountId && o.status !== "cancelled")
      .length;
  }

  async list(query: DiscountListQuery): Promise<Paginated<DiscountWithUsed>> {
    const search = query.search?.toLowerCase();
    const matched = this.active()
      .filter((r) => !search || r.code.toLowerCase().includes(search))
      .filter((r) => !query.status || resolveDiscountStatus(r, query.now) === query.status)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const items: DiscountWithUsed[] = [];
    for (const row of matched.slice(offsetOf(query), offsetOf(query) + query.limit)) {
      items.push({ ...this.view(row), used: await this.countUsage(row.id) });
    }
    return { items, total: matched.length, page: query.page, limit: query.limit };
  }

  async create(data: NewDiscount, actor: Actor) {
    const by = actorToAuditString(actor);
    const at = this.now();
    const row: StoredDiscount = {
      ...data,
      createdAt: at,
      createdBy: by,
      updatedAt: at,
      updatedBy: by,
      deletedBy: null,
    };
    this.rows.push(row);
    return this.view(row);
  }

  async update(id: string, patch: DiscountPatch, actor: Actor) {
    const row = this.active().find((r) => r.id === id);
    if (!row) throw new Error("discount not found");
    Object.assign(row, patch, { updatedAt: this.now(), updatedBy: actorToAuditString(actor) });
    return this.view(row);
  }

  async softDelete(id: string, actor: Actor) {
    const row = this.active().find((r) => r.id === id);
    if (row) row.deletedBy = actorToAuditString(actor);
  }

  async stats(now: Date): Promise<DiscountStats> {
    const rows = this.active();
    const statusOf = (r: StoredDiscount) => resolveDiscountStatus(r, now);
    const count = (status: string) => rows.filter((r) => statusOf(r) === status).length;
    let available = 0;
    for (const row of rows) {
      if (statusOf(row) !== "active") continue;
      if (row.usageLimit === null || row.usageLimit > (await this.countUsage(row.id))) available++;
    }
    const since = now.getTime() - 30 * DAY_MS;
    const used = this.orders.orders.filter(
      (o) => o.discountId !== null && o.status !== "cancelled",
    );
    return {
      totalActiveDiscounts: available,
      totalExpiringSoon: rows.filter(
        (r) =>
          r.status === "active" &&
          r.endDate >= now &&
          r.endDate.getTime() <= now.getTime() + 7 * DAY_MS,
      ).length,
      totalRedemptions: used.length,
      totalRevenueImpact: used
        .filter((o) => o.orderDate.getTime() >= since)
        .reduce((acc, o) => acc + o.discountAmount, 0),
      statusCounts: {
        all: rows.length,
        active: count("active"),
        scheduled: count("scheduled"),
        expired: count("expired"),
        inactive: count("inactive"),
      },
    };
  }

  async findTargetName(type: EntityTarget, id: string): Promise<string | null> {
    switch (type) {
      case "product":
        return this.catalog.products.find((p) => p.id === id && p.deletedBy === null)?.name ?? null;
      case "category":
        return (
          this.catalog.categories.find((c) => c.id === id && c.deletedBy === null)?.name ?? null
        );
      case "collection":
        return (
          this.catalog.collections.find((c) => c.id === id && c.deletedBy === null)?.name ?? null
        );
      case "customer":
        return this.customers.rows.find((c) => c.id === id)?.name ?? null;
    }
  }

  async collectionIdsByProductIds(productIds: string[]) {
    const map = new Map<string, string[]>();
    for (const item of this.catalog.collectionItems) {
      if (item.deletedBy !== null) continue;
      const variant = this.catalog.variants.find((v) => v.id === item.variantId);
      if (!variant || !productIds.includes(variant.productId)) continue;
      const list = map.get(variant.productId) ?? [];
      if (!list.includes(item.collectionId)) list.push(item.collectionId);
      map.set(variant.productId, list);
    }
    return map;
  }
}

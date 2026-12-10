import {
  type Customer,
  type CustomerWithRecent,
  loyalWindowStart,
  NEW_CUSTOMER_DAYS,
  resolveCustomerSegment,
  VIP_LIFETIME_VALUE,
} from "../../src/domain/customer/customer";
import type {
  CustomerListQuery,
  CustomerPatch,
  CustomerRepository,
  CustomerStats,
  NewCustomer,
} from "../../src/domain/customer/customer.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { offsetOf, type Paginated } from "../../src/domain/shared/pagination";
import type { InMemoryOrderRepository } from "./in-memory-order.repository";

const DAY_MS = 24 * 60 * 60 * 1000;

export class InMemoryCustomerRepository implements CustomerRepository {
  readonly rows: Customer[] = [];
  private tick = Date.parse("2026-12-01T00:00:00.000Z");

  constructor(private readonly orders: InMemoryOrderRepository) {}

  private now() {
    this.tick += 1;
    return new Date(this.tick);
  }

  private recent(customerId: string, now: Date): number {
    const since = loyalWindowStart(now);
    return this.orders.orders.filter(
      (o) => o.customerId === customerId && o.status === "completed" && o.orderDate >= since,
    ).length;
  }

  private withRecent(row: Customer, now: Date): CustomerWithRecent {
    return { ...row, recentCompletedOrders: this.recent(row.id, now) };
  }

  /** Helper test: customer tanpa melewati use case. */
  seed(data: Partial<Customer> & { name: string; email: string; phone: string }): Customer {
    const at = this.now();
    const row: Customer = {
      id: `cust-${this.rows.length + 1}`,
      totalOrder: 0,
      lifetimeValue: 0,
      lastOrderAt: null,
      joinedAt: at,
      internalNotes: null,
      userId: null,
      createdAt: at,
      createdBy: "system",
      updatedAt: at,
      updatedBy: "system",
      ...data,
    };
    this.rows.push(row);
    return row;
  }

  private find(predicate: (c: Customer) => boolean): Customer | null {
    const row = this.rows.find(predicate);
    return row ? { ...row } : null;
  }

  async findById(id: string) {
    return this.find((c) => c.id === id);
  }

  async findByIdWithRecent(id: string, now: Date) {
    const row = this.rows.find((c) => c.id === id);
    return row ? this.withRecent(row, now) : null;
  }

  async findByEmail(email: string) {
    return this.find((c) => c.email === email);
  }

  async findByPhone(phone: string) {
    return this.find((c) => c.phone === phone);
  }

  async lockUser(_userId: string) {}

  async findByUserId(userId: string) {
    return this.find((c) => c.userId === userId);
  }

  async findUnlinkedByEmail(email: string) {
    return this.find((c) => c.email === email && c.userId === null);
  }

  async findUnlinkedByPhone(phone: string) {
    return this.find((c) => c.phone === phone && c.userId === null);
  }

  async linkUser(customerId: string, userId: string, actor: Actor) {
    const row = this.rows.find((c) => c.id === customerId);
    if (!row) throw new Error("customer not found");
    Object.assign(row, { userId, updatedAt: this.now(), updatedBy: actorToAuditString(actor) });
    return { ...row };
  }

  async create(data: NewCustomer, actor: Actor) {
    const by = actorToAuditString(actor);
    const at = this.now();
    const row: Customer = {
      id: data.id,
      name: data.name,
      email: data.email,
      phone: data.phone,
      totalOrder: 0,
      lifetimeValue: 0,
      lastOrderAt: null,
      joinedAt: data.joinedAt,
      internalNotes: null,
      userId: data.userId ?? null,
      createdAt: at,
      createdBy: by,
      updatedAt: at,
      updatedBy: by,
    };
    this.rows.push(row);
    return { ...row };
  }

  async update(id: string, patch: CustomerPatch, actor: Actor) {
    const row = this.rows.find((c) => c.id === id);
    if (!row) throw new Error("customer not found");
    Object.assign(row, patch, { updatedAt: this.now(), updatedBy: actorToAuditString(actor) });
    return { ...row };
  }

  async recordCompletedOrder(
    customerId: string,
    orderTotal: number,
    orderDate: Date,
    actor: Actor,
  ) {
    const row = this.rows.find((c) => c.id === customerId);
    if (!row) return;
    row.totalOrder += 1;
    row.lifetimeValue += orderTotal;
    row.lastOrderAt = row.lastOrderAt && row.lastOrderAt > orderDate ? row.lastOrderAt : orderDate;
    row.updatedBy = actorToAuditString(actor);
    row.updatedAt = this.now();
  }

  async list(query: CustomerListQuery): Promise<Paginated<CustomerWithRecent>> {
    const search = query.search?.toLowerCase();
    const sign = query.dir === "asc" ? 1 : -1;
    const value = (c: Customer): number | string => {
      switch (query.sort) {
        case "ltv":
          return c.lifetimeValue;
        case "totalOrder":
          return c.totalOrder;
        case "lastOrderAt":
          return c.lastOrderAt?.getTime() ?? Number.NEGATIVE_INFINITY;
        case "joinedAt":
          return c.joinedAt.getTime();
        case "name":
          return c.name;
      }
    };
    const filtered = this.rows
      .map((c) => this.withRecent(c, query.now))
      .filter(
        (c) => !search || [c.name, c.email, c.phone].some((v) => v.toLowerCase().includes(search)),
      )
      .filter(
        (c) => query.segment === "all" || resolveCustomerSegment(c, query.now) === query.segment,
      )
      .sort((a, b) => {
        const x = value(a);
        const y = value(b);
        const cmp = x < y ? -1 : x > y ? 1 : 0;
        return cmp * sign || b.id.localeCompare(a.id);
      });
    return {
      items: filtered.slice(offsetOf(query), offsetOf(query) + query.limit),
      total: filtered.length,
      page: query.page,
      limit: query.limit,
    };
  }

  async listAll(now: Date) {
    return [...this.rows]
      .sort((a, b) => b.joinedAt.getTime() - a.joinedAt.getTime())
      .map((c) => this.withRecent(c, now));
  }

  async stats(now: Date): Promise<CustomerStats> {
    const total = this.rows.length;
    const newSince = now.getTime() - NEW_CUSTOMER_DAYS * DAY_MS;
    const sum = this.rows.reduce((acc, c) => acc + c.lifetimeValue, 0);
    return {
      totalCustomers: total,
      vipCustomers: this.rows.filter((c) => c.lifetimeValue >= VIP_LIFETIME_VALUE).length,
      newThisMonth: this.rows.filter((c) => c.joinedAt.getTime() >= newSince).length,
      avgLifetimeValue: total === 0 ? 0 : Math.round(sum / total),
    };
  }
}

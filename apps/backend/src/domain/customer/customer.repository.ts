import type { CustomerSegmentFilter, CustomerSort } from "@khena/shared";
import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type { Customer, CustomerWithRecent } from "./customer";

export interface NewCustomer {
  id: string;
  name: string;
  email: string;
  phone: string;
  joinedAt: Date;
  userId?: string | null;
}

export interface CustomerPatch {
  name?: string;
  email?: string;
  phone?: string;
  internalNotes?: string | null;
}

export interface CustomerListQuery extends PageQuery {
  search?: string;
  segment: CustomerSegmentFilter;
  sort: CustomerSort;
  dir: "asc" | "desc";
  /** Acuan waktu segmen (jendela 12 bulan dan 30 hari). */
  now: Date;
}

export interface CustomerStats {
  totalCustomers: number;
  vipCustomers: number;
  newThisMonth: number;
  avgLifetimeValue: number;
}

/** Semua query baca hanya mengembalikan baris yang belum di-soft delete. */
export interface CustomerRepository {
  findById(id: string): Promise<Customer | null>;
  findByIdWithRecent(id: string, now: Date): Promise<CustomerWithRecent | null>;
  findByEmail(email: string): Promise<Customer | null>;
  findByPhone(phone: string): Promise<Customer | null>;
  /**
   * Serialisasi pemetaan akun → customer: dua checkout paralel milik user yang sama tidak
   * boleh sama-sama membuat customer (advisory lock sampai transaksi selesai).
   */
  lockUser(userId: string): Promise<void>;
  findByUserId(userId: string): Promise<Customer | null>;
  /** Hanya customer yang belum tertaut ke akun website mana pun. */
  findUnlinkedByEmail(email: string): Promise<Customer | null>;
  findUnlinkedByPhone(phone: string): Promise<Customer | null>;
  linkUser(customerId: string, userId: string, actor: Actor): Promise<Customer>;
  create(data: NewCustomer, actor: Actor): Promise<Customer>;
  update(id: string, patch: CustomerPatch, actor: Actor): Promise<Customer>;
  /** Atomik di SQL: total_order + 1, lifetime_value + total, last_order_at = greatest(...). */
  recordCompletedOrder(
    customerId: string,
    orderTotal: number,
    orderDate: Date,
    actor: Actor,
  ): Promise<void>;
  list(query: CustomerListQuery): Promise<Paginated<CustomerWithRecent>>;
  /** Seluruh customer aktif (export CSV), terbaru dulu. */
  listAll(now: Date): Promise<CustomerWithRecent[]>;
  stats(now: Date): Promise<CustomerStats>;
}

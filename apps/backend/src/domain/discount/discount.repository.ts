import type { DiscountDisplayStatus } from "@khena/shared";
import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type { Discount, EntityTarget } from "./discount";

export interface NewDiscount {
  id: string;
  code: string;
  startDate: Date;
  endDate: Date;
  usageLimit: number | null;
  status: Discount["status"];
  discountType: Discount["discountType"];
  discountValue: number;
  appliesToType: Discount["appliesToType"];
  appliesToId: string | null;
}

export type DiscountPatch = Partial<Omit<NewDiscount, "id">>;

export interface DiscountWithUsed extends Discount {
  /** Jumlah order non-cancelled yang memakai kode ini. */
  used: number;
}

export interface DiscountListQuery extends PageQuery {
  search?: string;
  status?: DiscountDisplayStatus;
  now: Date;
}

export interface DiscountStats {
  totalActiveDiscounts: number;
  totalExpiringSoon: number;
  totalRedemptions: number;
  totalRevenueImpact: number;
  statusCounts: {
    all: number;
    active: number;
    scheduled: number;
    expired: number;
    inactive: number;
  };
}

/** Semua query baca hanya mengembalikan baris yang belum di-soft delete. */
export interface DiscountRepository {
  findById(id: string): Promise<Discount | null>;
  /** Cocokkan persis (kode sudah uppercase). `exceptId` dikecualikan saat update. */
  findByCode(code: string, exceptId?: string): Promise<Discount | null>;
  /** `select ... for update`: wajib di dalam transaksi checkout supaya batas pemakaian aman. */
  findByCodeForUpdate(code: string): Promise<Discount | null>;
  /** Order non-cancelled yang memakai diskon ini. */
  countUsage(discountId: string): Promise<number>;
  list(query: DiscountListQuery): Promise<Paginated<DiscountWithUsed>>;
  create(data: NewDiscount, actor: Actor): Promise<Discount>;
  update(id: string, patch: DiscountPatch, actor: Actor): Promise<Discount>;
  softDelete(id: string, actor: Actor): Promise<void>;
  stats(now: Date): Promise<DiscountStats>;
  /** Nama sasaran entitas, null kalau barisnya tidak ada atau sudah dihapus. */
  findTargetName(type: EntityTarget, id: string): Promise<string | null>;
  /** productId → id collection yang memuat salah satu varian produk itu. */
  collectionIdsByProductIds(productIds: string[]): Promise<Map<string, string[]>>;
}

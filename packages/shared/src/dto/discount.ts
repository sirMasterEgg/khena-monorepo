import type { DiscountDisplayStatus, DiscountStatus, DiscountTarget, DiscountType } from "../enums";
import type { AuditDto } from "./access";
import type { CheckoutItemInput } from "./order";

export interface DiscountListItemDto {
  id: string;
  code: string;
  discountType: DiscountType;
  discountValue: number;
  appliesToType: DiscountTarget;
  appliesToId: string | null;
  startDate: string;
  endDate: string;
  /** Jumlah order yang memakai kode ini, selain yang berstatus cancelled. */
  used: number;
  usageLimit: number | null;
  /** Status turunan: scheduled/expired dihitung dari tanggal. */
  status: DiscountDisplayStatus;
}

export interface DiscountDto extends AuditDto {
  id: string;
  code: string;
  discountType: DiscountType;
  discountValue: number;
  appliesToType: DiscountTarget;
  appliesToId: string | null;
  /** Nama produk/kategori/collection/customer sasaran; null untuk sasaran scope. */
  targetName: string | null;
  startDate: string;
  endDate: string;
  usageLimit: number | null;
  used: number;
  status: DiscountDisplayStatus;
}

export interface DiscountStatsDto {
  totalActiveDiscounts: number;
  totalExpiringSoon: number;
  totalRedemptions: number;
  /** Σ discount_amount order non-cancelled dalam 30 hari terakhir. */
  totalRevenueImpact: number;
  statusCounts: {
    all: number;
    active: number;
    scheduled: number;
    expired: number;
    inactive: number;
  };
}

/** Body POST /api/admin/discounts. Tanggal ISO 8601 (date-time). Kode disimpan uppercase. */
export interface CreateDiscountRequest {
  code: string;
  discountType: DiscountType;
  /** percentage 1–100, fixed_amount ≥ 1, free_shipping dipaksa 0. */
  discountValue: number;
  appliesToType: DiscountTarget;
  appliesToId?: string | null;
  startDate: string;
  endDate: string;
  usageLimit?: number | null;
  status: DiscountStatus;
}

export type UpdateDiscountRequest = Partial<CreateDiscountRequest>;

/** Body POST /api/promo/validate. */
export interface PromoValidateRequest {
  code: string;
  items: CheckoutItemInput[];
  /** Email form checkout, penentu sasaran newsletter subscribers. */
  email?: string;
}

export interface PromoValidationResultDto {
  code: string;
  discountType: DiscountType;
  discountValue: number;
  subtotal: number;
  eligibleSubtotal: number;
  discountAmount: number;
  /** true: ongkir digratiskan; `discountAmount` baru diketahui saat checkout. */
  freeShipping: boolean;
}

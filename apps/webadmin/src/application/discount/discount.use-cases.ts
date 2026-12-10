import type {
  CreateDiscountRequest,
  DiscountStatus,
  DiscountTarget,
  DiscountType,
  UpdateDiscountRequest,
} from "@khena/shared";
import { isEntityTarget } from "../../domain/discount/discount";
import type { DiscountListQuery, DiscountRepository } from "../ports/discount-repository.port";

export interface DiscountFormValues {
  code: string;
  discountType: DiscountType;
  discountValue: number;
  appliesToType: DiscountTarget;
  /** "" = belum dipilih. Hanya relevan untuk sasaran entitas. */
  appliesToId: string;
  /** "YYYY-MM-DD" dari DateInput. */
  startDate: string;
  endDate: string;
  usageLimit?: number;
  status: DiscountStatus;
}

/** "2026-03-01" -> "2026-03-01T00:00:00.000Z" */
const toStartIso = (d: string) => new Date(`${d}T00:00:00.000Z`).toISOString();
/** "2026-03-31" -> "2026-03-31T23:59:59.999Z": endDate > startDate walau tanggalnya sama. */
const toEndIso = (d: string) => new Date(`${d}T23:59:59.999Z`).toISOString();

function baseBody(v: DiscountFormValues) {
  return {
    code: v.code.trim().toUpperCase(),
    discountType: v.discountType,
    discountValue: v.discountType === "free_shipping" ? 0 : v.discountValue,
    appliesToType: v.appliesToType,
    startDate: toStartIso(v.startDate),
    endDate: toEndIso(v.endDate),
    status: v.status,
  };
}

/** POST: `appliesToId` hanya dikirim untuk sasaran entitas, `usageLimit` kosong di-omit. */
export function buildCreateDiscountBody(v: DiscountFormValues): CreateDiscountRequest {
  return {
    ...baseBody(v),
    ...(isEntityTarget(v.appliesToType) ? { appliesToId: v.appliesToId } : {}),
    usageLimit: v.usageLimit ?? undefined,
  };
}

/** PATCH: `appliesToId` dan `usageLimit` dikirim `null` supaya benar-benar dikosongkan. */
export function buildUpdateDiscountBody(v: DiscountFormValues): UpdateDiscountRequest {
  return {
    ...baseBody(v),
    appliesToId: isEntityTarget(v.appliesToType) ? v.appliesToId : null,
    usageLimit: v.usageLimit ?? null,
  };
}

export const listDiscounts = (repo: DiscountRepository, query: DiscountListQuery) =>
  repo.list({ ...query, search: query.search?.trim() || undefined });
export const getDiscountStats = (repo: DiscountRepository) => repo.stats();
export const getDiscount = (repo: DiscountRepository, id: string) => repo.get(id);
export const createDiscount = (repo: DiscountRepository, v: DiscountFormValues) =>
  repo.create(buildCreateDiscountBody(v));
export const updateDiscount = (repo: DiscountRepository, id: string, v: DiscountFormValues) =>
  repo.update(id, buildUpdateDiscountBody(v));
export const deleteDiscount = (repo: DiscountRepository, id: string) => repo.remove(id);

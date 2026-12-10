import type {
  DiscountDisplayStatus,
  DiscountStatus,
  DiscountTarget,
  DiscountType,
} from "@khena/shared";
import { BusinessRuleError } from "../shared/errors";

export interface Discount {
  id: string;
  /** Uppercase dan ter-trim. */
  code: string;
  startDate: Date;
  endDate: Date;
  usageLimit: number | null;
  status: DiscountStatus;
  discountType: DiscountType;
  discountValue: number;
  appliesToType: DiscountTarget;
  appliesToId: string | null;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
}

/** Sasaran yang menunjuk satu baris di tabel lain (butuh applies_to_id). */
export const ENTITY_TARGETS = ["collection", "product", "category", "customer"] as const;
export type EntityTarget = (typeof ENTITY_TARGETS)[number];

export function isEntityTarget(type: DiscountTarget): type is EntityTarget {
  return (ENTITY_TARGETS as readonly string[]).includes(type);
}

export function normalizeDiscountCode(code: string): string {
  return code.trim().toUpperCase();
}

/** Hanya active/inactive yang disimpan; scheduled dan expired dihitung dari tanggal. */
export function resolveDiscountStatus(
  row: { status: DiscountStatus; startDate: Date; endDate: Date },
  now: Date,
): DiscountDisplayStatus {
  if (row.status === "inactive") return "inactive";
  if (now < row.startDate) return "scheduled";
  if (now > row.endDate) return "expired";
  return "active";
}

/** Aturan nilai dan tanggal. Mengembalikan nilai yang dinormalisasi (free_shipping dipaksa 0). */
export function validateDiscountRules(input: {
  discountType: DiscountType;
  discountValue: number;
  startDate: Date;
  endDate: Date;
}): number {
  if (input.endDate <= input.startDate) {
    throw new BusinessRuleError("end date must be after start date");
  }
  if (input.discountType === "percentage") {
    if (input.discountValue < 1 || input.discountValue > 100) {
      throw new BusinessRuleError("percentage value must be between 1 and 100");
    }
    return input.discountValue;
  }
  if (input.discountType === "fixed_amount") {
    if (input.discountValue < 1) {
      throw new BusinessRuleError("fixed amount value must be greater than 0");
    }
    return input.discountValue;
  }
  return 0;
}

/** Sasaran entitas wajib punya applies_to_id; sasaran scope melarangnya. */
export function assertTargetShape(type: DiscountTarget, id: string | null | undefined): void {
  if (isEntityTarget(type)) {
    if (!id) throw new BusinessRuleError("applies_to_id is required for this target type");
  } else if (id) {
    throw new BusinessRuleError("applies_to_id is not allowed for this target type");
  }
}

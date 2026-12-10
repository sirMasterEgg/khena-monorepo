import type { DiscountDto, DiscountListItemDto } from "@khena/shared";
import type {
  DiscountListItem,
  DiscountView,
} from "../../../../application/discount/discount-use-cases";

export function toDiscountListItemDto(d: DiscountListItem): DiscountListItemDto {
  return {
    id: d.id,
    code: d.code,
    discountType: d.discountType,
    discountValue: d.discountValue,
    appliesToType: d.appliesToType,
    appliesToId: d.appliesToId,
    startDate: d.startDate.toISOString(),
    endDate: d.endDate.toISOString(),
    used: d.used,
    usageLimit: d.usageLimit,
    status: d.displayStatus,
  };
}

export function toDiscountDto(d: DiscountView): DiscountDto {
  return {
    id: d.id,
    code: d.code,
    discountType: d.discountType,
    discountValue: d.discountValue,
    appliesToType: d.appliesToType,
    appliesToId: d.appliesToId,
    targetName: d.targetName,
    startDate: d.startDate.toISOString(),
    endDate: d.endDate.toISOString(),
    usageLimit: d.usageLimit,
    used: d.used,
    status: d.displayStatus,
    createdAt: d.createdAt.toISOString(),
    createdBy: d.createdBy,
    updatedAt: d.updatedAt.toISOString(),
    updatedBy: d.updatedBy,
  };
}

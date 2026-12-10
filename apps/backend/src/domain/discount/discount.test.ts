import { describe, expect, it } from "bun:test";
import { BusinessRuleError } from "../shared/errors";
import {
  assertTargetShape,
  isEntityTarget,
  normalizeDiscountCode,
  resolveDiscountStatus,
  validateDiscountRules,
} from "./discount";

const start = new Date("2026-12-01T00:00:00.000Z");
const end = new Date("2026-12-31T00:00:00.000Z");

describe("resolveDiscountStatus", () => {
  const row = { status: "active" as const, startDate: start, endDate: end };

  it("inactive menang atas tanggal", () => {
    expect(
      resolveDiscountStatus({ ...row, status: "inactive" }, new Date("2026-12-10T00:00:00.000Z")),
    ).toBe("inactive");
  });

  it("scheduled sebelum mulai, active di dalam rentang (batas inklusif), expired setelah selesai", () => {
    expect(resolveDiscountStatus(row, new Date("2026-11-30T23:59:59.000Z"))).toBe("scheduled");
    expect(resolveDiscountStatus(row, start)).toBe("active");
    expect(resolveDiscountStatus(row, end)).toBe("active");
    expect(resolveDiscountStatus(row, new Date("2027-01-01T00:00:00.000Z"))).toBe("expired");
  });
});

describe("validateDiscountRules", () => {
  const base = {
    discountType: "percentage" as const,
    discountValue: 10,
    startDate: start,
    endDate: end,
  };

  it("tanggal akhir harus setelah tanggal mulai", () => {
    expect(() => validateDiscountRules({ ...base, endDate: start })).toThrow(
      new BusinessRuleError("end date must be after start date"),
    );
  });

  it("percentage 1 sampai 100", () => {
    expect(() => validateDiscountRules({ ...base, discountValue: 0 })).toThrow(
      "percentage value must be between 1 and 100",
    );
    expect(() => validateDiscountRules({ ...base, discountValue: 101 })).toThrow(
      "percentage value must be between 1 and 100",
    );
    expect(validateDiscountRules({ ...base, discountValue: 100 })).toBe(100);
  });

  it("fixed_amount minimal 1", () => {
    expect(() =>
      validateDiscountRules({ ...base, discountType: "fixed_amount", discountValue: 0 }),
    ).toThrow("fixed amount value must be greater than 0");
    expect(validateDiscountRules({ ...base, discountType: "fixed_amount", discountValue: 1 })).toBe(
      1,
    );
  });

  it("free_shipping dipaksa 0, tidak ditolak", () => {
    expect(
      validateDiscountRules({ ...base, discountType: "free_shipping", discountValue: 99 }),
    ).toBe(0);
  });
});

describe("sasaran dan kode", () => {
  it("sasaran entitas wajib id, sasaran scope melarang id", () => {
    expect(() => assertTargetShape("product", null)).toThrow(
      "applies_to_id is required for this target type",
    );
    expect(() => assertTargetShape("all_products", "x")).toThrow(
      "applies_to_id is not allowed for this target type",
    );
    expect(() => assertTargetShape("vip_customer", undefined)).not.toThrow();
    expect(() => assertTargetShape("customer", "x")).not.toThrow();
  });

  it("empat sasaran entitas", () => {
    expect(
      ["collection", "product", "category", "customer", "all_products"].map((t) =>
        isEntityTarget(t as never),
      ),
    ).toEqual([true, true, true, true, false]);
  });

  it("kode di-trim dan uppercase", () => {
    expect(normalizeDiscountCode("  hemat10 ")).toBe("HEMAT10");
  });
});

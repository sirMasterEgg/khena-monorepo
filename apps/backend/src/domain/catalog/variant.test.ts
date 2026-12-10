import { describe, expect, it } from "bun:test";
import { BusinessRuleError } from "../shared/errors";
import {
  assertNoDuplicateSkus,
  assertValidCapitalPrice,
  assertValidDiscountPercent,
  assertValidMarketplacePrice,
  assertValidPrice,
  assertVariantSku,
  computeCompareAtPrice,
} from "./variant";

describe("assertVariantSku", () => {
  it("menerima SKU yang diawali baseSku dan tanda hubung", () => {
    expect(() => assertVariantSku("SOFA-001", "SOFA-001-BLK")).not.toThrow();
    expect(() => assertVariantSku("SOFA-001", `SOFA-001-${"X".repeat(55)}`)).not.toThrow();
  });

  it("menolak SKU yang tidak diawali baseSku-", () => {
    const error = (() => {
      try {
        assertVariantSku("SOFA-001", "MEJA-001-BLK");
      } catch (e) {
        return e;
      }
    })();
    expect(error).toBeInstanceOf(BusinessRuleError);
    expect((error as Error).message).toBe("variant sku must start with SOFA-001-");
    expect(() => assertVariantSku("SOFA-001", "SOFA-001")).toThrow(
      "variant sku must start with SOFA-001-",
    );
    expect(() => assertVariantSku("SOFA-001", "SOFA-0010")).toThrow("variant sku must start with");
  });

  it("menolak SKU dengan karakter tidak valid atau lebih dari 64 karakter", () => {
    expect(() => assertVariantSku("SOFA-001", "SOFA-001-blk")).toThrow("invalid variant sku");
    expect(() => assertVariantSku("SOFA-001", "SOFA-001-A B")).toThrow("invalid variant sku");
    expect(() => assertVariantSku("SOFA-001", `SOFA-001-${"X".repeat(56)}`)).toThrow(
      "invalid variant sku",
    );
    expect(() => assertVariantSku("SOFA-001", "SOFA-001--A")).toThrow("invalid variant sku");
  });
});

describe("assertNoDuplicateSkus", () => {
  it("menolak SKU dobel dalam satu daftar", () => {
    expect(() => assertNoDuplicateSkus(["A-1", "A-2"])).not.toThrow();
    expect(() => assertNoDuplicateSkus(["A-1", "A-2", "A-1"])).toThrow(
      "duplicate variant sku in request",
    );
  });
});

describe("assertValidPrice", () => {
  it("menerima integer 1..1.000.000.000", () => {
    expect(() => assertValidPrice(1)).not.toThrow();
    expect(() => assertValidPrice(1_000_000_000)).not.toThrow();
  });

  it("menolak nol, negatif, pecahan, dan terlalu besar", () => {
    for (const bad of [0, -5, 10.5, 1_000_000_001, Number.NaN]) {
      expect(() => assertValidPrice(bad)).toThrow("invalid price");
    }
  });
});

describe("computeCompareAtPrice", () => {
  it("tanpa diskon tidak ada harga coret", () => {
    expect(computeCompareAtPrice(1000, null)).toBeNull();
    expect(computeCompareAtPrice(1000, 0)).toBeNull();
  });

  it("harga coret = harga / (1 - diskon), dibulatkan", () => {
    expect(computeCompareAtPrice(4_500_000, 10)).toBe(5_000_000);
    expect(computeCompareAtPrice(1000, 33)).toBe(1493);
  });
});

describe("assertValidDiscountPercent / capital / marketplace", () => {
  it("diskon 0–99 atau kosong", () => {
    expect(() => assertValidDiscountPercent(null)).not.toThrow();
    expect(() => assertValidDiscountPercent(99)).not.toThrow();
    expect(() => assertValidDiscountPercent(100)).toThrow(BusinessRuleError);
    expect(() => assertValidDiscountPercent(-1)).toThrow("invalid discount percent");
    expect(() => assertValidDiscountPercent(1.5)).toThrow(BusinessRuleError);
  });

  it("harga modal >= 0, harga marketplace kosong atau > 0", () => {
    expect(() => assertValidCapitalPrice(0)).not.toThrow();
    expect(() => assertValidCapitalPrice(-1)).toThrow("invalid capital price");
    expect(() => assertValidMarketplacePrice(null)).not.toThrow();
    expect(() => assertValidMarketplacePrice(0)).toThrow("invalid marketplace price");
  });
});

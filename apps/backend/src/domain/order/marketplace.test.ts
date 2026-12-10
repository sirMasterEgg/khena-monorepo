import { describe, expect, it } from "bun:test";
import {
  marketplaceUnitPrice,
  normalizeMarketplaceName,
  normalizeMarketplaceOrderId,
} from "./marketplace";

describe("normalizeMarketplaceName", () => {
  it("lowercase dan trim", () => {
    expect(normalizeMarketplaceName(" Shopee ")).toBe("shopee");
    expect(normalizeMarketplaceName("Tokopedia")).toBe("tokopedia");
  });

  it("menolak kosong dan karakter aneh", () => {
    expect(() => normalizeMarketplaceName("  ")).toThrow("invalid marketplace");
    expect(() => normalizeMarketplaceName("shop;ee")).toThrow("invalid marketplace");
    expect(() => normalizeMarketplaceName("a".repeat(51))).toThrow("invalid marketplace");
  });
});

describe("normalizeMarketplaceOrderId", () => {
  it("trim, menolak kosong dan lebih dari 30 karakter", () => {
    expect(normalizeMarketplaceOrderId(" SHP-1 ")).toBe("SHP-1");
    expect(() => normalizeMarketplaceOrderId("  ")).toThrow("order id is required");
    expect(() => normalizeMarketplaceOrderId("x".repeat(31))).toThrow("order id is too long");
  });
});

describe("marketplaceUnitPrice", () => {
  it("revenue / quantity kalau habis dibagi", () => {
    expect(marketplaceUnitPrice("A", 2, 500_000)).toBe(250_000);
    expect(marketplaceUnitPrice("A", 1, 900_000)).toBe(900_000);
    expect(marketplaceUnitPrice("A", 3, 0)).toBe(0);
  });

  it("menolak tidak habis dibagi, quantity dan revenue tidak valid", () => {
    expect(() => marketplaceUnitPrice("A", 3, 100)).toThrow(
      "revenue must be divisible by quantity for A",
    );
    expect(() => marketplaceUnitPrice("A", 0, 100)).toThrow("invalid quantity for A");
    expect(() => marketplaceUnitPrice("A", 1.5, 100)).toThrow("invalid quantity for A");
    expect(() => marketplaceUnitPrice("A", 1, -1)).toThrow("invalid revenue for A");
  });
});

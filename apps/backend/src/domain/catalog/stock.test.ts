import { describe, expect, it } from "bun:test";
import { assertSufficientStock, assertValidAdjustment, assertValidInitialStock } from "./stock";

describe("assertValidAdjustment", () => {
  it("menerima integer bukan nol sampai ±100.000", () => {
    for (const ok of [1, -1, 100_000, -100_000])
      expect(() => assertValidAdjustment(ok)).not.toThrow();
  });

  it("menolak nol, pecahan, dan di luar batas", () => {
    for (const bad of [0, 1.5, 100_001, -100_001, Number.NaN]) {
      expect(() => assertValidAdjustment(bad)).toThrow("invalid quantity");
    }
  });
});

describe("assertValidInitialStock", () => {
  it("menerima 0..100.000 dan menolak negatif atau pecahan", () => {
    expect(() => assertValidInitialStock(0)).not.toThrow();
    expect(() => assertValidInitialStock(5)).not.toThrow();
    expect(() => assertValidInitialStock(-1)).toThrow("invalid quantity");
    expect(() => assertValidInitialStock(2.5)).toThrow("invalid quantity");
  });
});

describe("assertSufficientStock", () => {
  it("lolos kalau saldo setelah perubahan tidak negatif", () => {
    expect(() => assertSufficientStock("X-1", 5, -5)).not.toThrow();
    expect(() => assertSufficientStock("X-1", 0, 3)).not.toThrow();
  });

  it("menolak kalau saldo menjadi negatif, dengan SKU di pesan", () => {
    expect(() => assertSufficientStock("SOFA-001-BLK", 5, -6)).toThrow(
      "insufficient stock for SOFA-001-BLK",
    );
  });
});

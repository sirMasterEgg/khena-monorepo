import { describe, expect, it } from "bun:test";
import { BusinessRuleError } from "../shared/errors";
import {
  assertPublishable,
  assertValidBaseSku,
  assertValidDimension,
  assertValidMinStockAlert,
  assertValidProductName,
  assertValidWeight,
  normalizeSku,
} from "./product";

describe("normalizeSku", () => {
  it("memangkas dan mengubah ke huruf besar", () => {
    expect(normalizeSku("  sofa-001 ")).toBe("SOFA-001");
  });
});

describe("assertValidBaseSku", () => {
  it("menerima huruf besar, angka, dan tanda hubung antar segmen", () => {
    for (const ok of ["SOFA-001", "A", "KURSI-KAYU-02", "X".repeat(40)]) {
      expect(() => assertValidBaseSku(ok)).not.toThrow();
    }
  });

  it("menolak huruf kecil, spasi, tanda hubung di tepi/ganda, kosong, dan lebih dari 40 karakter", () => {
    for (const bad of [
      "sofa-001",
      "SOFA 001",
      "-SOFA",
      "SOFA-",
      "SOFA--001",
      "",
      "X".repeat(41),
      "SOFA_001",
    ]) {
      expect(() => assertValidBaseSku(bad)).toThrow(BusinessRuleError);
    }
    expect(() => assertValidBaseSku("sofa")).toThrow("invalid base sku");
  });
});

describe("assertValidWeight", () => {
  it("menerima integer 1..1.000.000", () => {
    expect(() => assertValidWeight(1)).not.toThrow();
    expect(() => assertValidWeight(1_000_000)).not.toThrow();
  });

  it("menolak nol, negatif, pecahan, dan terlalu besar", () => {
    for (const bad of [0, -1, 1.5, 1_000_001, Number.NaN]) {
      expect(() => assertValidWeight(bad)).toThrow("invalid weight");
    }
  });
});

describe("assertPublishable", () => {
  it("lolos kalau ada minimal satu varian visible", () => {
    expect(() =>
      assertPublishable([{ visibility: "hidden" }, { visibility: "visible" }]),
    ).not.toThrow();
  });

  it("menolak kalau tidak ada varian atau semuanya hidden", () => {
    expect(() => assertPublishable([])).toThrow("published product requires a visible variant");
    expect(() => assertPublishable([{ visibility: "hidden" }])).toThrow(BusinessRuleError);
  });
});

describe("assertValidDimension", () => {
  it("menerima null/undefined dan integer 1..100.000", () => {
    for (const ok of [null, undefined, 1, 100_000])
      expect(() => assertValidDimension(ok)).not.toThrow();
  });

  it("menolak nol, negatif, pecahan, dan terlalu besar", () => {
    for (const bad of [0, -1, 1.5, 100_001])
      expect(() => assertValidDimension(bad)).toThrow("invalid dimension");
  });
});

describe("assertValidMinStockAlert", () => {
  it("menerima integer 0..1.000.000 dan menolak sisanya", () => {
    expect(() => assertValidMinStockAlert(0)).not.toThrow();
    expect(() => assertValidMinStockAlert(-1)).toThrow("invalid min stock alert");
    expect(() => assertValidMinStockAlert(2.5)).toThrow("invalid min stock alert");
  });
});

describe("assertValidProductName", () => {
  it("menolak nama kosong dan lebih dari 200 karakter", () => {
    expect(() => assertValidProductName("x".repeat(200))).not.toThrow();
    for (const bad of ["", "x".repeat(201)]) {
      expect(() => assertValidProductName(bad)).toThrow("invalid product name");
    }
  });
});

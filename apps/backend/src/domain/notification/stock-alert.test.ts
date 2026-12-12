import { describe, expect, it } from "bun:test";
import { detectStockAlerts } from "./stock-alert";

function detect(before: number | undefined, after: number, minStockAlert = 5) {
  return detectStockAlerts(
    ["v1"],
    new Map(before === undefined ? [] : [["v1", before]]),
    new Map([["v1", after]]),
    new Map([["v1", { sku: "KRS-1", productName: "Kursi", minStockAlert }]]),
  ).map((alert) => alert.kind);
}

describe("detectStockAlerts", () => {
  it("turun melewati batas minimum → low, dengan data varian", () => {
    expect(
      detectStockAlerts(
        ["v1"],
        new Map([["v1", 10]]),
        new Map([["v1", 5]]),
        new Map([["v1", { sku: "KRS-1", productName: "Kursi", minStockAlert: 5 }]]),
      ),
    ).toEqual([{ kind: "low", sku: "KRS-1", productName: "Kursi", qty: 5 }]);
  });

  it("sudah di bawah batas dan turun lagi → tidak ada", () => {
    expect(detect(5, 4)).toEqual([]);
  });

  it("habis → out (bukan low)", () => {
    expect(detect(1, 0)).toEqual(["out"]);
    expect(detect(10, 0)).toEqual(["out"]);
  });

  it("sudah habis → tidak ada", () => {
    expect(detect(0, 0)).toEqual([]);
  });

  it("stok naik → tidak ada", () => {
    expect(detect(0, 10)).toEqual([]);
    expect(detect(2, 4)).toEqual([]);
  });

  it("batas minimum 0 → tidak pernah low", () => {
    expect(detect(10, 1, 0)).toEqual([]);
    expect(detect(1, 0, 0)).toEqual(["out"]);
  });

  it("saldo yang tidak ada di map dianggap 0; varian tanpa info dilewati", () => {
    expect(detect(undefined, 3)).toEqual([]);
    expect(detectStockAlerts(["x"], new Map([["x", 3]]), new Map(), new Map())).toEqual([]);
  });
});

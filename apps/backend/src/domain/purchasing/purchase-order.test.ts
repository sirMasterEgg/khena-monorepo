import { describe, expect, it } from "bun:test";
import { BusinessRuleError, ConflictError } from "../shared/errors";
import {
  assertCanDelete,
  assertCanTransition,
  assertDeliveryDate,
  assertEditable,
  assertValidDate,
  assertValidLines,
  buildPoInvoiceNumber,
  calculateTotalAmount,
} from "./purchase-order";

const line = (variantId: string, quantity = 1, unitCost = 100) => ({
  variantId,
  quantity,
  unitCost,
});

describe("transisi status PO", () => {
  it("mengizinkan draft→ordered/cancelled dan ordered→received/cancelled", () => {
    expect(() => assertCanTransition("draft", "ordered")).not.toThrow();
    expect(() => assertCanTransition("draft", "cancelled")).not.toThrow();
    expect(() => assertCanTransition("ordered", "received")).not.toThrow();
    expect(() => assertCanTransition("ordered", "cancelled")).not.toThrow();
  });

  it("menolak transisi lain, termasuk dari status terminal", () => {
    for (const [from, to] of [
      ["draft", "received"],
      ["ordered", "draft"],
      ["received", "cancelled"],
      ["received", "received"],
      ["cancelled", "ordered"],
    ] as const) {
      expect(() => assertCanTransition(from, to)).toThrow("invalid status transition");
    }
  });
});

describe("aturan edit dan hapus", () => {
  it("isi hanya boleh diubah saat draft/ordered", () => {
    expect(() => assertEditable("draft")).not.toThrow();
    expect(() => assertEditable("ordered")).not.toThrow();
    expect(() => assertEditable("received")).toThrow("purchase order can no longer be edited");
    expect(() => assertEditable("cancelled")).toThrow(BusinessRuleError);
  });

  it("PO received tidak boleh dihapus (409)", () => {
    expect(() => assertCanDelete("received")).toThrow(ConflictError);
    for (const status of ["draft", "ordered", "cancelled"] as const) {
      expect(() => assertCanDelete(status)).not.toThrow();
    }
  });
});

describe("assertValidLines", () => {
  it("menolak kosong kecuali allowEmpty, duplikat, jumlah dan harga tidak valid", () => {
    expect(() => assertValidLines([])).toThrow("products must not be empty");
    expect(() => assertValidLines([], { allowEmpty: true })).not.toThrow();
    expect(() => assertValidLines([line("a"), line("a")])).toThrow("duplicate product in items");
    for (const quantity of [0, -1, 1.5, 100_001]) {
      expect(() => assertValidLines([line("a", quantity)])).toThrow("invalid quantity");
    }
    for (const unitCost of [-1, 2.5]) {
      expect(() => assertValidLines([line("a", 1, unitCost)])).toThrow("invalid unit cost");
    }
    expect(() => assertValidLines([line("a", 1, 0)])).not.toThrow();
  });
});

describe("total, tanggal, dan nomor", () => {
  it("total = Σ quantity × unitCost", () => {
    expect(calculateTotalAmount([line("a", 2, 1500), line("b", 3, 200)])).toBe(3600);
    expect(calculateTotalAmount([])).toBe(0);
  });

  it("tanggal harus nyata dan estimasi tidak sebelum tanggal pesan", () => {
    expect(() => assertValidDate("2026-02-30")).toThrow("invalid date");
    expect(() => assertValidDate("2026-2-3")).toThrow("invalid date");
    expect(() => assertValidDate("2028-02-29")).not.toThrow();
    expect(() => assertDeliveryDate("2026-12-05", "2026-12-04")).toThrow(
      "expected delivery date must not be before order date",
    );
    expect(() => assertDeliveryDate("2026-12-05", "2026-12-05")).not.toThrow();
    expect(() => assertDeliveryDate("2026-12-05", null)).not.toThrow();
  });

  it("nomor PO-YYYYMM-NNNN dari tanggal pesan", () => {
    expect(buildPoInvoiceNumber("2026-12-05", 1)).toBe("PO-202612-0001");
    expect(buildPoInvoiceNumber("2027-01-31", 12345)).toBe("PO-202701-12345");
  });
});

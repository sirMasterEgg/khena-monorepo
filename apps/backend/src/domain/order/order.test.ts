import { describe, expect, it } from "bun:test";
import { BusinessRuleError } from "../shared/errors";
import {
  assertCanEditDetails,
  assertCanPackItem,
  assertCanTransition,
  assertCheckoutItems,
  assertOfflineItems,
  assertOnlineOrderFields,
  buildInvoiceNumber,
  calculateTotals,
  invoicePeriod,
  mapMidtransStatus,
  normalizePostalCode,
} from "./order";

describe("assertCanTransition", () => {
  const paid = { status: "pending", paymentStatus: "paid" } as const;

  it("mengizinkan transisi yang sah untuk order paid", () => {
    expect(() => assertCanTransition(paid, "processing", {})).not.toThrow();
    expect(() =>
      assertCanTransition({ status: "processing", paymentStatus: "paid" }, "shipped", {
        trackingNumber: "JNE123",
      }),
    ).not.toThrow();
    expect(() =>
      assertCanTransition({ status: "shipped", paymentStatus: "paid" }, "completed", {}),
    ).not.toThrow();
  });

  it("menolak transisi yang tidak ada di tabel, termasuk dari status akhir", () => {
    const error = (() => {
      try {
        assertCanTransition(paid, "completed", {});
      } catch (e) {
        return e;
      }
    })();
    expect(error).toBeInstanceOf(BusinessRuleError);
    expect((error as Error).message).toBe("cannot change status from pending to completed");
    expect(() =>
      assertCanTransition({ status: "completed", paymentStatus: "paid" }, "cancelled", {}),
    ).toThrow("cannot change status from completed to cancelled");
    expect(() =>
      assertCanTransition({ status: "cancelled", paymentStatus: "failed" }, "pending", {}),
    ).toThrow("cannot change status");
  });

  it("order belum paid hanya boleh dibatalkan", () => {
    expect(() =>
      assertCanTransition({ status: "pending", paymentStatus: "unpaid" }, "processing", {}),
    ).toThrow("unpaid order can only be cancelled");
    expect(() =>
      assertCanTransition({ status: "pending", paymentStatus: "unpaid" }, "cancelled", {}),
    ).not.toThrow();
  });

  it("shipped wajib nomor resi tidak kosong", () => {
    const processing = { status: "processing", paymentStatus: "paid" } as const;
    for (const trackingNumber of [undefined, null, "", "   "]) {
      expect(() => assertCanTransition(processing, "shipped", { trackingNumber })).toThrow(
        "tracking number is required",
      );
    }
  });
});

describe("calculateTotals", () => {
  it("menjumlah baris dan ongkir sebagai integer", () => {
    expect(
      calculateTotals(
        [
          { unitPrice: 750_000, quantity: 2 },
          { unitPrice: 2_250_000, quantity: 1 },
        ],
        15_000,
      ),
    ).toEqual({ subtotal: 3_750_000, total: 3_765_000 });
    expect(calculateTotals([], 0)).toEqual({ subtotal: 0, total: 0 });
  });

  it("total = subtotal - potongan + ongkir; potongan 0 sama dengan tanpa promo", () => {
    const lines = [{ unitPrice: 500_000, quantity: 2 }];
    expect(calculateTotals(lines, 20_000, 100_000)).toEqual({
      subtotal: 1_000_000,
      total: 920_000,
    });
    expect(calculateTotals(lines, 20_000, 0)).toEqual(calculateTotals(lines, 20_000));
    // Free shipping: potongan = ongkir.
    expect(calculateTotals(lines, 20_000, 20_000).total).toBe(1_000_000);
  });

  it("potongan negatif atau melebihi subtotal + ongkir ditolak", () => {
    const lines = [{ unitPrice: 100, quantity: 1 }];
    expect(() => calculateTotals(lines, 10, 111)).toThrow("invalid discount amount");
    expect(() => calculateTotals(lines, 10, -1)).toThrow("invalid discount amount");
    expect(calculateTotals(lines, 10, 110).total).toBe(0);
  });
});

describe("nomor invoice", () => {
  it("periode dan format memakai UTC dan minimal 4 digit", () => {
    expect(invoicePeriod(new Date("2026-12-09T10:00:00Z"))).toBe("202612");
    expect(buildInvoiceNumber("WEB", new Date("2026-12-09T10:00:00Z"), 1)).toBe("WEB-202612-0001");
    expect(buildInvoiceNumber("WEB", new Date("2026-01-05T00:00:00Z"), 12345)).toBe(
      "WEB-202601-12345",
    );
  });

  it("tengah malam UTC menentukan bulan, bukan zona lokal", () => {
    expect(invoicePeriod(new Date("2026-11-30T23:59:59Z"))).toBe("202611");
    expect(invoicePeriod(new Date("2026-12-01T00:00:00Z"))).toBe("202612");
  });
});

describe("assertCheckoutItems", () => {
  it("menerima 1–20 baris dengan jumlah 1–99", () => {
    expect(() =>
      assertCheckoutItems([
        { sku: "A", quantity: 1 },
        { sku: "B", quantity: 99 },
      ]),
    ).not.toThrow();
    expect(() =>
      assertCheckoutItems(Array.from({ length: 20 }, (_, i) => ({ sku: `S${i}`, quantity: 1 }))),
    ).not.toThrow();
  });

  it("menolak kosong, terlalu banyak, jumlah tidak valid, dan SKU dobel", () => {
    expect(() => assertCheckoutItems([])).toThrow("invalid quantity");
    expect(() =>
      assertCheckoutItems(Array.from({ length: 21 }, (_, i) => ({ sku: `S${i}`, quantity: 1 }))),
    ).toThrow("too many items");
    for (const quantity of [0, -1, 100, 1.5])
      expect(() => assertCheckoutItems([{ sku: "A", quantity }])).toThrow("invalid quantity");
    expect(() =>
      assertCheckoutItems([
        { sku: "A", quantity: 1 },
        { sku: "A", quantity: 2 },
      ]),
    ).toThrow("duplicate item: A");
  });
});

describe("normalizePostalCode", () => {
  it("menerima 5 digit (dipangkas) dan menolak sisanya", () => {
    expect(normalizePostalCode(" 40115 ")).toBe("40115");
    for (const bad of ["4011", "401155", "4011a", ""])
      expect(() => normalizePostalCode(bad)).toThrow("invalid postal code");
  });
});

describe("mapMidtransStatus", () => {
  it("memetakan status transaksi Midtrans", () => {
    expect(mapMidtransStatus("settlement")).toBe("paid");
    expect(mapMidtransStatus("capture", "accept")).toBe("paid");
    expect(mapMidtransStatus("capture", "challenge")).toBe("ignore");
    expect(mapMidtransStatus("capture")).toBe("ignore");
    expect(mapMidtransStatus("deny")).toBe("failed");
    expect(mapMidtransStatus("cancel")).toBe("failed");
    expect(mapMidtransStatus("expire")).toBe("expired");
    for (const other of ["pending", "refund", "authorize", "apa-saja"])
      expect(mapMidtransStatus(other)).toBe("ignore");
  });
});

describe("assertCanTransition status sama", () => {
  it("menolak pindah ke status yang sama", () => {
    expect(() =>
      assertCanTransition({ status: "processing", paymentStatus: "paid" }, "processing", {}),
    ).toThrow("order already in status processing");
  });
});

describe("assertCanPackItem / assertCanEditDetails", () => {
  it("menolak order completed dan cancelled", () => {
    expect(() => assertCanPackItem({ status: "completed" })).toThrow(
      "cannot pack item on completed order",
    );
    expect(() => assertCanPackItem({ status: "cancelled" })).toThrow(
      "cannot pack item on cancelled order",
    );
    expect(() => assertCanEditDetails({ status: "completed" })).toThrow(
      "cannot edit on completed order",
    );
    expect(() => assertCanEditDetails({ status: "cancelled" })).toThrow(
      "cannot edit on cancelled order",
    );
  });

  it("mengizinkan order pending, processing, dan shipped", () => {
    for (const status of ["pending", "processing", "shipped"] as const) {
      expect(() => assertCanPackItem({ status })).not.toThrow();
      expect(() => assertCanEditDetails({ status })).not.toThrow();
    }
  });
});

describe("assertOfflineItems", () => {
  it("menolak daftar kosong dan SKU ganda", () => {
    expect(() => assertOfflineItems([])).toThrow("items must not be empty");
    expect(() => assertOfflineItems([{ sku: "A" }, { sku: "A" }])).toThrow(
      "duplicate product in items",
    );
    expect(() => assertOfflineItems([{ sku: "A" }, { sku: "B" }])).not.toThrow();
  });
});

describe("assertOnlineOrderFields", () => {
  const complete = {
    buyerEmail: "a@b.id",
    buyerPhone: "0812",
    shippingAddress: "Jl. A",
    shippingCity: "Bandung",
    shippingProvince: "Jawa Barat",
    shippingPostalCode: "40111",
    paymentProvider: "midtrans",
    trackingTokenHash: "hash",
  };

  it("order online wajib lengkap", () => {
    expect(() => assertOnlineOrderFields({ channel: "online", ...complete })).not.toThrow();
    expect(() =>
      assertOnlineOrderFields({ channel: "online", ...complete, shippingCity: null }),
    ).toThrow("online order requires");
    expect(() =>
      assertOnlineOrderFields({ channel: "online", ...complete, buyerEmail: "" }),
    ).toThrow(BusinessRuleError);
  });

  it("kanal offline boleh kosong", () => {
    const empty = {
      buyerEmail: null,
      buyerPhone: null,
      shippingAddress: null,
      shippingCity: null,
      shippingProvince: null,
      shippingPostalCode: null,
      paymentProvider: null,
      trackingTokenHash: null,
    };
    for (const channel of ["order_sales", "pos", "marketplace"] as const) {
      expect(() => assertOnlineOrderFields({ channel, ...empty })).not.toThrow();
    }
  });
});

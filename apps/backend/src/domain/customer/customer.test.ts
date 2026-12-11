import { describe, expect, it } from "bun:test";
import {
  averageOrder,
  isVipLifetimeValue,
  loyalWindowStart,
  resolveCustomerSegment,
} from "./customer";

const now = new Date("2026-12-10T00:00:00.000Z");
const old = new Date("2025-01-01T00:00:00.000Z");

describe("isVipLifetimeValue", () => {
  it("ambang 100 juta inklusif", () => {
    expect(isVipLifetimeValue(99_999_999)).toBe(false);
    expect(isVipLifetimeValue(100_000_000)).toBe(true);
  });
});

describe("resolveCustomerSegment", () => {
  it("vip kalau lifetime value minimal 100 juta, walau baru bergabung", () => {
    expect(
      resolveCustomerSegment(
        { lifetimeValue: 100_000_000, recentCompletedOrders: 0, joinedAt: now },
        now,
      ),
    ).toBe("vip");
  });

  it("99.999.999 belum vip", () => {
    expect(
      resolveCustomerSegment(
        { lifetimeValue: 99_999_999, recentCompletedOrders: 0, joinedAt: old },
        now,
      ),
    ).toBe("regular");
  });

  it("loyal kalau minimal 3 order completed dalam 12 bulan terakhir", () => {
    expect(
      resolveCustomerSegment({ lifetimeValue: 1, recentCompletedOrders: 3, joinedAt: old }, now),
    ).toBe("loyal");
    expect(
      resolveCustomerSegment({ lifetimeValue: 1, recentCompletedOrders: 2, joinedAt: old }, now),
    ).toBe("regular");
  });

  it("vip mengalahkan loyal, loyal mengalahkan new", () => {
    expect(
      resolveCustomerSegment(
        { lifetimeValue: 200_000_000, recentCompletedOrders: 5, joinedAt: now },
        now,
      ),
    ).toBe("vip");
    expect(
      resolveCustomerSegment({ lifetimeValue: 0, recentCompletedOrders: 3, joinedAt: now }, now),
    ).toBe("loyal");
  });

  it("new kalau bergabung 30 hari terakhir (batas inklusif), setelahnya regular", () => {
    const edge = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    expect(
      resolveCustomerSegment({ lifetimeValue: 0, recentCompletedOrders: 0, joinedAt: edge }, now),
    ).toBe("new");
    expect(
      resolveCustomerSegment(
        { lifetimeValue: 0, recentCompletedOrders: 0, joinedAt: new Date(edge.getTime() - 1) },
        now,
      ),
    ).toBe("regular");
  });
});

describe("customer helper", () => {
  it("jendela loyal mundur 12 bulan", () => {
    expect(loyalWindowStart(now).toISOString()).toBe("2025-12-10T00:00:00.000Z");
  });

  it("average order dibulatkan dan 0 kalau belum ada order", () => {
    expect(averageOrder(0, 0)).toBe(0);
    expect(averageOrder(3, 1_000_000)).toBe(333_333);
  });
});

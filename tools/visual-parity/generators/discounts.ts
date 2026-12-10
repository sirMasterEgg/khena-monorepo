import { api, both, data, type FixtureSet, ISO, list, ok } from "./lib";

const AUDIT = { createdBy: "admin:adm-1", updatedBy: "admin:adm-1" };

const DISCOUNTS = [
  {
    id: "dis-1",
    code: "WELCOME10",
    discountType: "percentage",
    discountValue: 10,
    appliesToType: "all_products",
    appliesToId: null,
    startDate: "2026-11-01T00:00:00.000Z",
    endDate: "2026-12-31T23:59:59.999Z",
    used: 42,
    usageLimit: 100,
    status: "active",
  },
  {
    id: "dis-2",
    code: "NEWYEAR250",
    discountType: "fixed_amount",
    discountValue: 250_000,
    appliesToType: "orders_over_10_million",
    appliesToId: null,
    startDate: "2027-01-01T00:00:00.000Z",
    endDate: "2027-01-15T23:59:59.999Z",
    used: 0,
    usageLimit: null,
    status: "scheduled",
  },
  {
    id: "dis-3",
    code: "FREESHIP",
    discountType: "free_shipping",
    discountValue: 0,
    appliesToType: "vip_customer",
    appliesToId: null,
    startDate: "2026-08-01T00:00:00.000Z",
    endDate: "2026-09-30T23:59:59.999Z",
    used: 87,
    usageLimit: 100,
    status: "expired",
  },
  {
    id: "dis-4",
    code: "PAUSED15",
    discountType: "percentage",
    discountValue: 15,
    appliesToType: "newsletter_subscribers",
    appliesToId: null,
    startDate: "2026-10-01T00:00:00.000Z",
    endDate: "2026-12-31T23:59:59.999Z",
    used: 3,
    usageLimit: 50,
    status: "inactive",
  },
];

type Discount = (typeof DISCOUNTS)[number];

function detail(set: FixtureSet, d: Discount) {
  const base = { ...d, targetName: null, createdAt: ISO.a, updatedAt: ISO.a };
  return set === "old" ? base : { ...base, ...AUDIT };
}

function scenario(set: FixtureSet, kind: "full" | "empty") {
  const p = api(set);
  const full = kind === "full";
  const first = DISCOUNTS[0];
  if (!first) throw new Error("fixture kosong");
  return {
    [`GET ${p}/discounts`]: ok(list(full ? DISCOUNTS : [], { limit: 10 })),
    [`GET ${p}/discounts/stats`]: ok(
      data(
        full
          ? {
              totalActiveDiscounts: 1,
              totalExpiringSoon: 0,
              totalRedemptions: 132,
              totalRevenueImpact: 6_450_000,
              statusCounts: { all: 4, active: 1, scheduled: 1, expired: 1, inactive: 1 },
            }
          : {
              totalActiveDiscounts: 0,
              totalExpiringSoon: 0,
              totalRedemptions: 0,
              totalRevenueImpact: 0,
              statusCounts: { all: 0, active: 0, scheduled: 0, expired: 0, inactive: 0 },
            },
      ),
    ),
    [`GET ${p}/discounts/:id`]: ok(data(detail(set, first))),
    [`GET ${p}/products`]: ok(list([], { limit: 20 })),
    [`GET ${p}/categories`]: ok(list([], { limit: 20 })),
    [`GET ${p}/collections`]: ok(list([], { limit: 20 })),
    [`GET ${p}/customers`]: ok(list([], { limit: 20 })),
  };
}

export function generateDiscounts(): void {
  both("discounts-full", (set) => scenario(set, "full"));
  both("discounts-empty", (set) => scenario(set, "empty"));
}

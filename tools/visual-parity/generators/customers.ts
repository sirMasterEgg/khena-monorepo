import { api, both, data, type FixtureSet, list, ok } from "./lib";

const CUSTOMERS = [
  {
    id: "cus-1",
    name: "Siti Rahmawati",
    email: "siti@example.com",
    phone: "0812-1111-2222",
    totalOrder: 8,
    lifetimeValue: 32_000_000,
    lastOrderAt: "2026-11-20T03:00:00.000Z",
    joinedAt: "2026-01-12T03:00:00.000Z",
    segment: "vip",
  },
  {
    id: "cus-2",
    name: "Budi Santoso",
    email: "budi@example.com",
    phone: "0813-3333-4444",
    totalOrder: 4,
    lifetimeValue: 9_600_000,
    lastOrderAt: "2026-11-02T03:00:00.000Z",
    joinedAt: "2026-05-03T03:00:00.000Z",
    segment: "loyal",
  },
  {
    id: "cus-3",
    name: "Ayu Lestari",
    email: "ayu@example.com",
    phone: "0857-5555-6666",
    totalOrder: 1,
    lifetimeValue: 1_250_000,
    lastOrderAt: "2026-11-18T03:00:00.000Z",
    joinedAt: "2026-11-15T03:00:00.000Z",
    segment: "new",
  },
  {
    id: "cus-4",
    name: "Dewa Putra",
    email: "dewa@example.com",
    phone: "0821-7777-8888",
    totalOrder: 0,
    lifetimeValue: 0,
    lastOrderAt: null,
    joinedAt: "2026-09-01T03:00:00.000Z",
    segment: "regular",
  },
];

type Customer = (typeof CUSTOMERS)[number];

const STATUSES = ["completed", "shipped", "processing", "pending"] as const;

/** Riwayat order. Backpanel lama memakai data dummy `getCustomerOrders`; di sini bentuknya disamakan. */
function orders(set: FixtureSet, c: Customer) {
  const per = c.totalOrder > 0 ? Math.round(c.lifetimeValue / c.totalOrder) : 0;
  return Array.from({ length: Math.min(c.totalOrder, 10) }, (_, i) => {
    const code = `ORD-${c.id}${String(i + 1).padStart(3, "0")}`;
    const status = STATUSES[i % STATUSES.length];
    if (set === "old") return { id: code, date: c.joinedAt, total: per, status };
    return {
      id: `ord-${c.id}-${i + 1}`,
      invoiceNumber: code,
      orderDate: c.joinedAt,
      channel: "website",
      status,
      paymentStatus: "paid",
      buyerName: c.name,
      buyerEmail: c.email,
      total: per,
      itemCount: 1,
      isGuest: false,
      marketplaceName: null,
      deliveryDate: null,
    };
  });
}

function detail(set: FixtureSet, c: Customer) {
  const base = {
    id: c.id,
    name: c.name,
    email: c.email,
    phone: c.phone,
    joinedAt: c.joinedAt,
    internalNotes: "Prefers delivery on weekends",
    totalOrders: c.totalOrder,
    lifetimeValue: c.lifetimeValue,
    averageOrder: c.totalOrder > 0 ? Math.round(c.lifetimeValue / c.totalOrder) : 0,
    segment: c.segment,
  };
  if (set === "old") return base;
  const items = orders(set, c);
  return {
    ...base,
    orders: {
      items,
      meta: { page: 1, limit: 10, total: items.length, totalPages: items.length === 0 ? 0 : 1 },
    },
  };
}

const EMPTY_STATS = { totalCustomers: 0, vipCustomers: 0, newThisMonth: 0, avgLifetimeValue: 0 };

function scenario(set: FixtureSet, kind: "full" | "empty" | "no-orders") {
  const p = api(set);
  const detailCustomer = kind === "no-orders" ? CUSTOMERS[3] : CUSTOMERS[0];
  if (!detailCustomer) throw new Error("fixture kosong");
  const full = kind === "full";
  return {
    [`GET ${p}/customers`]: ok(list(full ? CUSTOMERS : [], { limit: 10 })),
    [`GET ${p}/customers/stats`]: ok(
      data(
        full
          ? { totalCustomers: 4, vipCustomers: 1, newThisMonth: 1, avgLifetimeValue: 10_712_500 }
          : EMPTY_STATS,
      ),
    ),
    [`GET ${p}/customers/:id`]: ok(data(detail(set, detailCustomer))),
  };
}

export function generateCustomers(): void {
  both("customers-full", (set) => scenario(set, "full"));
  both("customers-empty", (set) => scenario(set, "empty"));
  both("customers-no-orders", (set) => scenario(set, "no-orders"));
}

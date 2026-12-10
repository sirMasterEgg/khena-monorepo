import { api, both, created, data, type FixtureSet, list, ok } from "./lib";

const ORDERS = [
  {
    id: "mo-1",
    marketplace: "tokopedia",
    orderId: "TKP-1001",
    buyerName: "Budi Santoso",
    date: "2026-11-28",
    items: [
      { sku: "SOFA-001-GRY", name: "Sofa Minimalis - Abu-abu", quantity: 1, unitPrice: 4_500_000 },
      { sku: "KURSI-001-BLK", name: "Kursi Makan - Hitam", quantity: 2, unitPrice: 850_000 },
    ],
  },
  {
    id: "mo-2",
    marketplace: "shopee",
    orderId: "SHP-2002",
    buyerName: "Siti Rahma",
    date: "2026-11-29",
    items: [{ sku: "RAK-001-WHT", name: "Rak Buku - Putih", quantity: 1, unitPrice: 1_250_000 }],
  },
];

function order(set: FixtureSet, o: (typeof ORDERS)[number]) {
  const total = o.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  if (set === "old") {
    return {
      id: o.id,
      orderId: o.orderId,
      marketplace: o.marketplace,
      date: o.date,
      buyerName: o.buyerName,
      totalRevenue: total,
      items: o.items.map((i, n) => ({
        id: `${o.id}-i${n}`,
        variantSku: i.sku,
        productName: i.name,
        quantity: i.quantity,
        revenue: i.unitPrice * i.quantity,
      })),
    };
  }
  return {
    id: o.id,
    marketplace: o.marketplace,
    orderId: o.orderId,
    buyerName: o.buyerName,
    orderDate: o.date,
    total,
    items: o.items.map((i) => ({ ...i, revenue: i.unitPrice * i.quantity })),
  };
}

const STATS = {
  totalRevenue: 9_450_000,
  totalOrders: 2,
  uniqueSkus: 3,
  channels: [
    { marketplace: "Tokopedia", revenue: 8_200_000, orders: 1, skus: 2 },
    { marketplace: "Shopee", revenue: 1_250_000, orders: 1, skus: 1 },
  ],
};

const EMPTY_STATS = { totalRevenue: 0, totalOrders: 0, uniqueSkus: 0, channels: [] };

function scenario(set: FixtureSet, kind: "full" | "empty") {
  const full = kind === "full";
  const p = api(set);
  const first = ORDERS[0];
  if (!first) throw new Error("fixture kosong");
  const posVariants = [
    set === "old"
      ? {
          detailProductId: "var-1",
          variantName: "Sofa Minimalis - Abu-abu",
          sku: "SOFA-001-GRY",
          price: 4_500_000,
          stock: 12,
          imageUrl: null,
        }
      : {
          variantId: "var-1",
          sku: "SOFA-001-GRY",
          name: "Sofa Minimalis - Abu-abu",
          price: 4_500_000,
          stock: 12,
          imageUrl: null,
        },
  ];
  return {
    [`GET ${p}/marketplace/stats`]: ok(data(full ? STATS : EMPTY_STATS)),
    [`GET ${p}/marketplace/orders`]: ok(
      list(full ? ORDERS.map((o) => order(set, o)) : [], { limit: 10 }),
    ),
    [`POST ${p}/marketplace/log`]: created(data(order(set, first))),
    // Pencarian varian pada modal Log order (lama: katalog kasir; baru: endpoint khusus marketplace).
    [`GET ${p}/${set === "old" ? "point-of-sales" : "marketplace"}/product-variants`]: ok(
      set === "old" ? list(posVariants, { limit: 20 }) : data(posVariants),
    ),
  };
}

export function generateMarketplaces(): void {
  both("marketplaces-full", (set) => scenario(set, "full"));
  both("marketplaces-empty", (set) => scenario(set, "empty"));
}

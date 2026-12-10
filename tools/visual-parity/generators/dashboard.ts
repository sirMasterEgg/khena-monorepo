import { api, asset, both, data, type FixtureSet, ok } from "./lib";

/** Bentuk dashboard backend lama dan baru sama persis (backend baru meniru kontrak lama). */
const SALES = [
  { period: "2026-11-23", revenue: 4_500_000, orders: 2 },
  { period: "2026-11-24", revenue: 0, orders: 0 },
  { period: "2026-11-25", revenue: 1_700_000, orders: 1 },
  { period: "2026-11-26", revenue: 9_100_000, orders: 3 },
  { period: "2026-11-27", revenue: 2_300_000, orders: 1 },
  { period: "2026-11-28", revenue: 0, orders: 0 },
  { period: "2026-11-29", revenue: 6_750_000, orders: 2 },
];

const RECENT = [
  {
    id: "ord-1",
    invoiceNumber: "INV-2026-0101",
    orderDate: "2026-11-29T03:00:00.000Z",
    customerName: "Maya Anggraini",
    total: 4_500_000,
    status: "completed",
    createdVia: "online",
  },
  {
    id: "ord-2",
    invoiceNumber: "INV-2026-0100",
    orderDate: "2026-11-28T05:30:00.000Z",
    customerName: null,
    total: 850_000,
    status: "processing",
    createdVia: "pos",
  },
  {
    id: "ord-3",
    invoiceNumber: "INV-2026-0099",
    orderDate: "2026-11-27T08:15:00.000Z",
    customerName: "Bagus Hartono",
    total: 2_300_000,
    status: "pending",
    createdVia: "marketplace",
  },
];

const TOP = [
  {
    detailProductId: "var-1",
    sku: "SOFA-001-GRY",
    productName: "Sofa Minimalis",
    colorName: "Abu-abu",
    quantitySold: 12,
    revenue: 54_000_000,
    imageUrl: asset("sofa-1.png"),
  },
  {
    detailProductId: "var-2",
    sku: "KURSI-001-BLK",
    productName: "Kursi Makan",
    colorName: "Hitam",
    quantitySold: 30,
    revenue: 25_500_000,
    imageUrl: asset("sofa-1.png"),
  },
  {
    detailProductId: "var-4",
    sku: "RAK-001-WHT",
    productName: "Rak Buku",
    colorName: "Putih",
    quantitySold: 5,
    revenue: 6_250_000,
    imageUrl: null,
  },
];

const STOCK_OUT = {
  detailProductId: "var-3",
  sku: "MEJA-001-OAK",
  productName: "Meja Kerja",
  quantity: 0,
  minStockAlert: 3,
  imageUrl: asset("sofa-1.png"),
};
const STOCK_LOW = {
  detailProductId: "var-4",
  sku: "RAK-001-WHT",
  productName: "Rak Buku",
  quantity: 2,
  minStockAlert: 5,
  imageUrl: null,
};

function summary(full: boolean) {
  return {
    period: { startDate: "2026-11-23", endDate: "2026-11-29", groupBy: "day" },
    totalRevenue: full ? 24_350_000 : 0,
    totalOrders: full ? 9 : 0,
    totalNewCustomers: full ? 4 : 0,
    totalContactMessages: full ? 7 : 0,
    salesOverview: full ? SALES : SALES.map((s) => ({ ...s, revenue: 0, orders: 0 })),
    recentOrders: full ? RECENT : [],
    topProducts: full ? TOP : [],
    pendingTasks: {
      orderAwaitingFulfillment: full ? 2 : 0,
      outOfStockProducts: full ? 1 : 0,
      lowStockProducts: full ? 1 : 0,
      unreadMessages: full ? 3 : 0,
      draftProducts: full ? 2 : 0,
    },
  };
}

const bucket = <T>(items: T[], total = items.length) => ({ total, items });

function pending(full: boolean) {
  if (!full) {
    return {
      orderAwaitingAction: bucket([]),
      outOfStockProducts: bucket([]),
      lowStockProducts: bucket([]),
      unreadMessages: bucket([]),
      draftProducts: bucket([]),
    };
  }
  return {
    orderAwaitingAction: bucket(
      [
        {
          id: "ord-2",
          invoiceNumber: "INV-2026-0100",
          orderDate: "2026-11-28T05:30:00.000Z",
          customerName: null,
          total: 850_000,
          status: "processing",
        },
        {
          id: "ord-3",
          invoiceNumber: "INV-2026-0099",
          orderDate: "2026-11-27T08:15:00.000Z",
          customerName: "Bagus Hartono",
          total: 2_300_000,
          status: "pending",
        },
      ],
      2,
    ),
    outOfStockProducts: bucket([STOCK_OUT]),
    lowStockProducts: bucket([STOCK_LOW]),
    unreadMessages: bucket(
      [
        {
          id: "inq-1",
          name: "Maya Anggraini",
          email: "maya@example.com",
          subject: "Custom dining table",
          createdAt: "2026-11-23T06:45:00.000Z",
        },
      ],
      3,
    ),
    draftProducts: bucket(
      [
        {
          id: "prd-9",
          name: "Lemari Pakaian",
          baseSku: "LEMARI-001",
          updatedAt: "2026-11-25T05:15:00.000Z",
        },
      ],
      2,
    ),
  };
}

function scenario(set: FixtureSet, full: boolean) {
  return {
    [`GET ${api(set)}/dashboard`]: ok(data(summary(full))),
    [`GET ${api(set)}/dashboard/pending`]: ok(data(pending(full))),
  };
}

export function generateDashboard() {
  both("dashboard-full", (set) => scenario(set, true));
  both("dashboard-empty", (set) => scenario(set, false));
}

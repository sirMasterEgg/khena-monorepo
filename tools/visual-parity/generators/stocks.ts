import { api, asset, both, data, type FixtureSet, ISO, list, ok } from "./lib";
import { MEDIA_FILES, oldFile } from "./media";

const sofa = MEDIA_FILES[0];
if (!sofa) throw new Error("media fixture kosong");

const ACTIVITY = [
  {
    id: "mv-1",
    source: "ADJUSTMENT",
    sku: "SOFA001-GREY",
    productName: "Oslo Sofa",
    quantity: 12,
    code: "adjustment",
    reason: "Received shipment",
    by: "Admin Khena",
    at: ISO.d,
  },
  {
    id: "mv-2",
    source: "SYSTEM",
    sku: "CHR002-OAK",
    productName: "Nordic Chair",
    quantity: -2,
    code: "order",
    reason: null,
    by: "system",
    at: ISO.c,
  },
  {
    id: "mv-3",
    source: "ADJUSTMENT",
    sku: "TBL003-WAL",
    productName: "Walnut Table",
    quantity: -1,
    code: "adjustment",
    reason: "Damaged item",
    by: "Admin Khena",
    at: ISO.b,
  },
  {
    id: "mv-4",
    source: "SYSTEM",
    sku: "SOFA001-GREY",
    productName: "Oslo Sofa",
    quantity: 20,
    code: "purchase_order",
    reason: null,
    by: "system",
    at: ISO.a,
  },
  {
    id: "mv-5",
    source: "ADJUSTMENT",
    sku: "CHR002-OAK",
    productName: "Nordic Chair",
    quantity: 5,
    code: "adjustment",
    reason: "Stock correction",
    by: "Admin Khena",
    at: ISO.a,
  },
  {
    id: "mv-6",
    source: "SYSTEM",
    sku: "TBL003-WAL",
    productName: "Walnut Table",
    quantity: -3,
    code: "pos",
    reason: null,
    by: "system",
    at: ISO.a,
  },
  {
    id: "mv-7",
    source: "ADJUSTMENT",
    sku: "SOFA001-GREY",
    productName: "Oslo Sofa",
    quantity: 4,
    code: "adjustment",
    reason: "Recount",
    by: "Admin Khena",
    at: ISO.a,
  },
];

const REORDER = [
  {
    id: "var-1",
    name: "Oslo Sofa",
    sku: "SOFA001-GREY",
    inStock: 0,
    reorderAt: 5,
    status: "OUT_OF_STOCK",
  },
  {
    id: "var-2",
    name: "Nordic Chair",
    sku: "CHR002-OAK",
    inStock: 3,
    reorderAt: 10,
    status: "RUNNING_LOW",
  },
  {
    id: "var-3",
    name: "Walnut Table",
    sku: "TBL003-WAL",
    inStock: 2,
    reorderAt: 4,
    status: "RUNNING_LOW",
  },
] as const;

const IMPORT_RESULT = {
  total: 3,
  successCount: 1,
  failedCount: 2,
  results: [
    { row: 1, sku: "CHR-001-BLK", status: "success" },
    { row: 2, sku: "NOPE-404", status: "failed", error: "product variant not found" },
    { row: 3, sku: "SOFA001-GREY", status: "failed", error: "insufficient stock for SOFA001-GREY" },
  ],
};

function scenario(set: FixtureSet, kind: "full" | "empty") {
  const p = api(set);
  const full = kind === "full";
  const activity = full ? ACTIVITY : [];
  const reorder = full ? REORDER : [];
  const stats = full
    ? {
        totalSku: 24,
        totalInventory: 1280,
        totalOutOfStock: 1,
        totalRunningLow: 2,
        totalUpdatesToday: 7,
        stockValue: 640_000_000,
      }
    : {
        totalSku: 0,
        totalInventory: 0,
        totalOutOfStock: 0,
        totalRunningLow: 0,
        totalUpdatesToday: 0,
        stockValue: 0,
      };
  const oldStats = {
    totalInventory: stats.totalInventory,
    totalOutOfStock: stats.totalOutOfStock,
    totalRunningLow: stats.totalRunningLow,
    totalUpdatesToday: stats.totalUpdatesToday,
  };
  return {
    [`GET ${p}/stocks/stats`]: ok(data(set === "old" ? oldStats : stats)),
    [`GET ${p}/stocks/adjustments/activity`]: ok(
      list(
        activity.slice(0, 7).map((a) => ({
          id: a.id,
          source: a.source,
          sku: a.sku,
          productName: a.productName,
          quantity: a.quantity,
          ...(set === "new" ? { reasonCode: a.code } : {}),
          reason: a.reason,
          by: a.by,
          timestamp: a.at,
        })),
        { limit: 5, total: activity.length },
      ),
    ),
    [`GET ${p}/stocks/reorder-list`]: ok(
      list(
        reorder.map((r) => ({
          ...r,
          ...(set === "old" ? { image: oldFile(sofa) } : { imageUrl: asset(sofa.file) }),
        })),
        { limit: 10 },
      ),
    ),
    [`GET ${p}/stocks/:sku/status`]: ok(
      data({ id: "var-1", sku: "SOFA001-GREY", name: "Oslo Sofa - Grey", inStock: 12 }),
    ),
    [`POST ${p}/stocks/bulk-adjustments`]: ok(data(IMPORT_RESULT)),
  };
}

export function generateStocks(): void {
  both("stocks-full", (set) => scenario(set, "full"));
  both("stocks-empty", (set) => scenario(set, "empty"));
}

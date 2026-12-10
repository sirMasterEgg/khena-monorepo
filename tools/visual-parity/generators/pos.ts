import { api, asset, both, created, data, type FixtureSet, list, ok } from "./lib";

const VARIANTS = [
  {
    id: "var-1",
    sku: "SOFA-001-GRY",
    name: "Sofa Minimalis - Abu-abu",
    price: 4_500_000,
    stock: 12,
    image: "sofa-1.png",
  },
  {
    id: "var-2",
    sku: "KURSI-001-BLK",
    name: "Kursi Makan - Hitam",
    price: 850_000,
    stock: 30,
    image: "sofa-1.png",
  },
  {
    id: "var-3",
    sku: "MEJA-001-OAK",
    name: "Meja Kerja - Oak",
    price: 2_300_000,
    stock: 0,
    image: "sofa-1.png",
  },
  {
    id: "var-4",
    sku: "RAK-001-WHT",
    name: "Rak Buku - Putih",
    price: 1_250_000,
    stock: 5,
    image: "sofa-1.png",
  },
];

function variant(set: FixtureSet, v: (typeof VARIANTS)[number]) {
  if (set === "old") {
    return {
      detailProductId: v.id,
      variantName: v.name,
      sku: v.sku,
      price: v.price,
      stock: v.stock,
      imageUrl: asset(v.image),
    };
  }
  return {
    variantId: v.id,
    sku: v.sku,
    name: v.name,
    price: v.price,
    stock: v.stock,
    imageUrl: asset(v.image),
  };
}

function receipt(set: FixtureSet) {
  const lines = [
    { v: VARIANTS[0], qty: 1 },
    { v: VARIANTS[1], qty: 2 },
  ];
  const items = lines.map(({ v, qty }) =>
    set === "old"
      ? {
          detailProductId: v?.id,
          sku: v?.sku,
          productName: v?.name,
          quantity: qty,
          unitPrice: v?.price,
          subtotal: (v?.price ?? 0) * qty,
        }
      : {
          sku: v?.sku,
          name: v?.name,
          quantity: qty,
          unitPrice: v?.price,
          lineTotal: (v?.price ?? 0) * qty,
        },
  );
  const total = 4_500_000 + 2 * 850_000;
  return set === "old"
    ? {
        id: "pos-1",
        invoiceNumber: "POS-202612-0001",
        orderDate: "2026-12-01T03:00:00.000Z",
        customerId: null,
        paymentMethod: "cash",
        cashierName: "Admin Khena",
        status: "completed",
        createdVia: "pos",
        totalAmount: total,
        total,
        items,
      }
    : {
        id: "pos-1",
        invoiceNumber: "POS-202612-0001",
        orderDate: "2026-12-01T03:00:00.000Z",
        customer: null,
        paymentMethod: "cash",
        cashierName: "Admin Khena",
        subtotal: total,
        discountCode: null,
        discountAmount: 0,
        total,
        items,
      };
}

function scenario(set: FixtureSet, kind: "full" | "empty") {
  const full = kind === "full";
  const rows = full ? VARIANTS.map((v) => variant(set, v)) : [];
  const p = api(set);
  const base = set === "old" ? "point-of-sales" : "pos";
  return {
    [`GET ${p}/${base}/product-variants`]: ok(
      set === "old" ? list(rows, { limit: 20 }) : data(rows),
    ),
    [`POST ${p}/${base}`]: created(data(receipt(set))),
    [`GET ${p}/categories`]: ok(list([], { limit: 100 })),
    [`GET ${p}/customers`]: ok(list([], { limit: 20 })),
  };
}

export function generatePos(): void {
  both("pos-full", (set) => scenario(set, "full"));
  both("pos-empty", (set) => scenario(set, "empty"));
}

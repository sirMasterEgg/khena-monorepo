import { api, both, data, type FixtureSet, ISO, list, ok } from "./lib";

const AUDIT = { createdBy: "admin:adm-1", updatedBy: "admin:adm-1" };

const SUPPLIERS = [
  {
    id: "sup-1",
    name: "Jati Makmur Furniture",
    contactPerson: "Bambang Sutrisno",
    phone: "0812-3456-7890",
    email: "sales@jatimakmur.example",
    note: "Lead time 3 weeks, minimum order 10 units",
  },
  {
    id: "sup-2",
    name: "Nusantara Textiles",
    contactPerson: null,
    phone: "+62 21 555 0102",
    email: null,
    note: null,
  },
  {
    id: "sup-3",
    name: "Bali Rattan Works",
    contactPerson: "Made Wirawan",
    phone: null,
    email: "made@balirattan.example",
    note: null,
  },
];

const PRODUCTS = [
  {
    variantId: "var-1",
    sku: "SOFA001-GREY",
    productName: "Oslo Sofa",
    quantity: 4,
    unitCost: 3_500_000,
  },
  {
    variantId: "var-2",
    sku: "CHR002-OAK",
    productName: "Nordic Chair",
    quantity: 10,
    unitCost: 750_000,
  },
];

const ORDERS = [
  {
    id: "po-1",
    invoiceNumber: "PO-202611-0003",
    supplierId: "sup-1",
    supplierName: "Jati Makmur Furniture",
    orderDate: "2026-11-24",
    expectedDeliveryDate: "2026-12-15",
    totalItems: 2,
    totalAmount: 21_500_000,
    status: "ordered",
  },
  {
    id: "po-2",
    invoiceNumber: "PO-202611-0002",
    supplierId: "sup-2",
    supplierName: "Nusantara Textiles",
    orderDate: "2026-11-18",
    expectedDeliveryDate: null,
    totalItems: 1,
    totalAmount: 4_200_000,
    status: "draft",
  },
  {
    id: "po-3",
    invoiceNumber: "PO-202611-0001",
    supplierId: "sup-3",
    supplierName: "Bali Rattan Works",
    orderDate: "2026-11-05",
    expectedDeliveryDate: "2026-11-20",
    totalItems: 3,
    totalAmount: 9_800_000,
    status: "received",
  },
  {
    id: "po-4",
    invoiceNumber: "PO-202610-0007",
    supplierId: "sup-1",
    supplierName: "Jati Makmur Furniture",
    orderDate: "2026-10-28",
    expectedDeliveryDate: null,
    totalItems: 1,
    totalAmount: 1_500_000,
    status: "cancelled",
  },
];

function supplier(set: FixtureSet, s: (typeof SUPPLIERS)[number], detail = false) {
  if (set === "old") {
    const base = {
      id: s.id,
      name: s.name,
      contactPerson: s.contactPerson,
      phone: s.phone,
      email: s.email,
    };
    return detail ? { ...base, note: s.note } : base;
  }
  return { ...s, createdAt: ISO.a, updatedAt: ISO.a, ...AUDIT };
}

function orderDetail(set: FixtureSet, o: (typeof ORDERS)[number]) {
  const products = PRODUCTS.map((p) =>
    set === "old"
      ? {
          detailProductId: p.variantId,
          sku: p.sku,
          productName: p.productName,
          quantity: p.quantity,
          unitCost: p.unitCost,
          subtotal: p.quantity * p.unitCost,
        }
      : { ...p, colorName: "Grey", subtotal: p.quantity * p.unitCost },
  );
  const base = {
    id: o.id,
    invoiceNumber: o.invoiceNumber,
    supplierId: o.supplierId,
    supplierName: o.supplierName,
    orderDate: o.orderDate,
    expectedDeliveryDate: o.expectedDeliveryDate,
    status: o.status,
    totalAmount: o.totalAmount,
    note: "Deliver to warehouse B",
    products,
  };
  return set === "old"
    ? base
    : { ...base, receivedAt: null, createdAt: ISO.a, updatedAt: ISO.a, ...AUDIT };
}

function scenario(set: FixtureSet, kind: "full" | "empty") {
  const p = api(set);
  const full = kind === "full";
  const suppliers = full ? SUPPLIERS : [];
  const orders = full ? ORDERS : [];
  const detailOrder = ORDERS[1];
  const detailSupplier = SUPPLIERS[0];
  if (!detailOrder || !detailSupplier) throw new Error("fixture kosong");
  return {
    [`GET ${p}/suppliers`]: ok(
      list(
        suppliers.map((s) => supplier(set, s)),
        { limit: 10 },
      ),
    ),
    [`GET ${p}/suppliers/:id`]: ok(data(supplier(set, detailSupplier, true))),
    [`GET ${p}/purchase-orders`]: ok(
      list(
        orders.map((o) =>
          set === "old"
            ? {
                id: o.id,
                invoiceNumber: o.invoiceNumber,
                supplierName: o.supplierName,
                orderDate: o.orderDate,
                totalItems: o.totalItems,
                totalAmount: o.totalAmount,
                status: o.status,
              }
            : o,
        ),
        { limit: 10 },
      ),
    ),
    [`GET ${p}/purchase-orders/stats`]: ok(
      data(
        full
          ? { onOrder: 1, onOrderValue: 21_500_000, totalSuppliers: 3 }
          : { onOrder: 0, onOrderValue: 0, totalSuppliers: 0 },
      ),
    ),
    [`GET ${p}/purchase-orders/:id`]: ok(data(orderDetail(set, detailOrder))),
    [`GET ${p}/products`]: ok(list([], { limit: 20 })),
  };
}

export function generatePurchasing(): void {
  both("purchasing-full", (set) => scenario(set, "full"));
  both("purchasing-empty", (set) => scenario(set, "empty"));
}

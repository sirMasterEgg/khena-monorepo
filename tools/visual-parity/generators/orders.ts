import { api, asset, both, created, data, type FixtureSet, ISO, list, ok } from "./lib";

const AUDIT = { createdBy: "admin:adm-1", updatedBy: "admin:adm-1" };
const IMG = "sofa-1.png";

type Status = "pending" | "processing" | "shipped" | "completed" | "cancelled";

const CUSTOMER = {
  id: "cus-1",
  name: "Siti Rahmawati",
  email: "siti@example.com",
  phone: "0812-1111-2222",
};

const ITEMS = [
  {
    id: "oi-1",
    variantId: "var-1",
    sku: "SOFA001-GREY",
    name: "Oslo Sofa - Grey",
    product: "Oslo Sofa",
    color: "Grey",
    quantity: 1,
    price: 3_500_000,
  },
  {
    id: "oi-2",
    variantId: "var-2",
    sku: "CHR002-OAK",
    name: "Nordic Chair - Oak",
    product: "Nordic Chair",
    color: "Oak",
    quantity: 4,
    price: 750_000,
  },
];

const ORDERS: {
  id: string;
  invoice: string;
  status: Status;
  date: string;
  customer: string;
  items: number;
  total: number;
  channel: string;
}[] = [
  {
    id: "ord-1",
    invoice: "SO-202611-0005",
    status: "pending",
    date: ISO.a,
    customer: "Siti Rahmawati",
    items: 2,
    total: 6_650_000,
    channel: "order_sales",
  },
  {
    id: "ord-2",
    invoice: "SO-202611-0004",
    status: "processing",
    date: ISO.b,
    customer: "Budi Santoso",
    items: 1,
    total: 3_500_000,
    channel: "order_sales",
  },
  {
    id: "ord-3",
    invoice: "KH-202611-0003",
    status: "shipped",
    date: ISO.c,
    customer: "Ayu Lestari",
    items: 3,
    total: 9_200_000,
    channel: "online",
  },
  {
    id: "ord-4",
    invoice: "POS-202611-0002",
    status: "completed",
    date: ISO.d,
    customer: "Walk-in customer",
    items: 1,
    total: 750_000,
    channel: "pos",
  },
  {
    id: "ord-5",
    invoice: "SO-202610-0001",
    status: "cancelled",
    date: ISO.a,
    customer: "Dewa Putra",
    items: 2,
    total: 1_500_000,
    channel: "order_sales",
  },
];

function listItem(set: FixtureSet, o: (typeof ORDERS)[number]) {
  if (set === "old") {
    return {
      id: o.id,
      invoiceNumber: o.invoice,
      date: o.date,
      customer: o.customer,
      items: {
        total: o.items,
        productVariants: [{ name: "Oslo Sofa - Grey", imageUrl: asset(IMG), price: 3_500_000 }],
      },
      total: o.total,
      status: o.status,
    };
  }
  return {
    id: o.id,
    invoiceNumber: o.invoice,
    orderDate: o.date,
    channel: o.channel,
    status: o.status,
    paymentStatus: "paid",
    buyerName: o.customer,
    buyerEmail: null,
    total: o.total,
    itemCount: o.items,
    isGuest: false,
    marketplaceName: null,
    deliveryDate: null,
  };
}

const STATS = {
  totalRevenue: 19_900_000,
  totalOrders: 5,
  averageOrderValue: 3_980_000,
  awaitingFulfillment: 2,
  total: {
    allOrders: 5,
    awaitingFulfillment: 2,
    pending: 1,
    processing: 1,
    shipped: 1,
    completed: 1,
    cancelled: 1,
  },
};

const EMPTY_STATS = {
  totalRevenue: 0,
  totalOrders: 0,
  averageOrderValue: 0,
  awaitingFulfillment: 0,
  total: {
    allOrders: 0,
    awaitingFulfillment: 0,
    pending: 0,
    processing: 0,
    shipped: 0,
    completed: 0,
    cancelled: 0,
  },
};

function detail(set: FixtureSet, status: Status) {
  const packed =
    status === "pending" ? [false, false] : status === "processing" ? [true, false] : [true, true];
  const subtotal = ITEMS.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const tracking = status === "shipped" || status === "completed" ? "JNE1234567890" : null;
  const delivery = {
    deliveryDate: "2026-12-01",
    deliveryTimeSlot: "morning",
    deliveryNotes: "Leave with the guard",
  };
  if (set === "old") {
    return {
      id: "ord-1",
      invoiceNumber: "SO-202611-0005",
      date: ISO.a,
      customer: { ...CUSTOMER, totalSpend: 48_000_000 },
      shipping: {
        address: "Jl. Melati No. 8",
        city: "Bandung",
        zipCode: "40115",
        province: "Jawa Barat",
        trackingNumber: tracking,
      },
      items: ITEMS.map((i, idx) => ({
        id: i.id,
        detailProductId: i.variantId,
        name: i.name,
        sku: i.sku,
        imageUrl: asset(IMG),
        quantity: i.quantity,
        price: i.price,
        isPacked: packed[idx],
      })),
      subtotal,
      shippingCost: 150_000,
      discount: 0,
      total: subtotal + 150_000,
      status,
      internalNote: "Handle with care",
      delivery: {
        deliveryDate: delivery.deliveryDate,
        timeSlot: delivery.deliveryTimeSlot,
        deliveryNotes: delivery.deliveryNotes,
      },
    };
  }
  return {
    id: "ord-1",
    invoiceNumber: "SO-202611-0005",
    orderDate: ISO.a,
    channel: "order_sales",
    status,
    paymentStatus: "paid",
    buyer: { name: CUSTOMER.name, email: CUSTOMER.email, phone: CUSTOMER.phone, userId: null },
    shipping: {
      recipientName: CUSTOMER.name,
      phone: CUSTOMER.phone,
      address: "Jl. Melati No. 8",
      city: "Bandung",
      province: "Jawa Barat",
      postalCode: "40115",
      notes: delivery.deliveryNotes,
    },
    courierCode: null,
    courierService: null,
    trackingNumber: tracking,
    subtotal,
    shippingAmount: 150_000,
    discountCode: null,
    discountAmount: 0,
    total: subtotal + 150_000,
    paymentType: null,
    paymentExpiresAt: null,
    paidAt: ISO.a,
    cancelledAt: null,
    cancelReason: null,
    adminNote: null,
    paymentMethod: "transfer",
    cashierName: null,
    note: "Handle with care",
    marketplaceName: null,
    deliveryDate: delivery.deliveryDate,
    deliveryTimeSlot: delivery.deliveryTimeSlot,
    items: ITEMS.map((i, idx) => ({
      id: i.id,
      sku: i.sku,
      productName: i.product,
      colorName: i.color,
      unitPrice: i.price,
      quantity: i.quantity,
      lineTotal: i.price * i.quantity,
      variantId: i.variantId,
      imageUrl: asset(IMG),
      isPacked: packed[idx],
      unitCost: 2_000_000,
    })),
    createdAt: ISO.a,
    updatedAt: ISO.a,
    ...AUDIT,
  };
}

const COMPANY = {
  name: "Khena Furniture",
  address: "Jl. Industri No. 1, Jakarta",
  phone: "021-555-0100",
  email: "hello@khena.example",
  zipCode: "12190",
};

function invoice(set: FixtureSet) {
  const subtotal = ITEMS.reduce((sum, i) => sum + i.price * i.quantity, 0);
  if (set === "old") {
    return {
      invoiceNumber: "SO-202611-0005",
      date: ISO.a,
      status: "processing",
      paymentMethod: "transfer",
      company: {
        name: COMPANY.name,
        address: COMPANY.address,
        phone: COMPANY.phone,
        email: COMPANY.email,
      },
      customer: {
        ...CUSTOMER,
        address: "Jl. Melati No. 8",
        city: "Bandung",
        province: "Jawa Barat",
        zipCode: "40115",
      },
      items: ITEMS.map((i) => ({
        name: i.name,
        sku: i.sku,
        quantity: i.quantity,
        unitPrice: i.price,
        subtotal: i.price * i.quantity,
      })),
      subtotal,
      shippingCost: 150_000,
      discount: 0,
      total: subtotal + 150_000,
      note: "Handle with care",
    };
  }
  return {
    invoiceNumber: "SO-202611-0005",
    orderDate: ISO.a,
    status: "processing",
    paymentStatus: "paid",
    paymentMethod: "transfer",
    company: COMPANY,
    customer: { name: CUSTOMER.name, email: CUSTOMER.email, phone: CUSTOMER.phone },
    shipping: {
      address: "Jl. Melati No. 8",
      city: "Bandung",
      province: "Jawa Barat",
      postalCode: "40115",
    },
    items: ITEMS.map((i) => ({
      sku: i.sku,
      name: i.name,
      quantity: i.quantity,
      unitPrice: i.price,
      lineTotal: i.price * i.quantity,
    })),
    subtotal,
    shippingAmount: 150_000,
    discountCode: null,
    discountAmount: 0,
    total: subtotal + 150_000,
    note: "Handle with care",
  };
}

function label(set: FixtureSet) {
  if (set === "old") {
    return {
      invoiceNumber: "SO-202611-0005",
      date: ISO.a,
      trackingNumber: null,
      sender: {
        name: COMPANY.name,
        address: COMPANY.address,
        phone: COMPANY.phone,
        zipCode: COMPANY.zipCode,
      },
      recipient: {
        name: CUSTOMER.name,
        phone: CUSTOMER.phone,
        address: "Jl. Melati No. 8",
        city: "Bandung",
        province: "Jawa Barat",
        zipCode: "40115",
      },
      totalItems: 5,
      totalWeightGram: 42_500,
      deliveryDate: null,
      timeSlot: null,
      deliveryNotes: null,
    };
  }
  return {
    invoiceNumber: "SO-202611-0005",
    orderDate: ISO.a,
    sender: COMPANY,
    recipient: {
      name: CUSTOMER.name,
      phone: CUSTOMER.phone,
      address: "Jl. Melati No. 8",
      city: "Bandung",
      province: "Jawa Barat",
      postalCode: "40115",
    },
    courierCode: null,
    courierService: null,
    trackingNumber: null,
    deliveryNotes: null,
    items: ITEMS.map((i) => ({ sku: i.sku, name: i.name, quantity: i.quantity })),
    totalItems: 5,
    totalWeightGram: 42_500,
  };
}

const CUSTOMERS_LIST = [
  {
    ...CUSTOMER,
    totalOrder: 8,
    lifetimeValue: 32_000_000,
    lastOrderAt: ISO.a,
    joinedAt: ISO.a,
    segment: "vip",
  },
  {
    id: "cus-2",
    name: "Budi Santoso",
    email: "budi@example.com",
    phone: "0813-3333-4444",
    totalOrder: 4,
    lifetimeValue: 9_600_000,
    lastOrderAt: ISO.b,
    joinedAt: ISO.b,
    segment: "loyal",
  },
];

function variants(set: FixtureSet) {
  const rows = ITEMS.map((i) =>
    set === "old"
      ? {
          detailProductId: i.variantId,
          variantName: i.name,
          sku: i.sku,
          price: i.price,
          stock: 12,
          imageUrl: asset(IMG),
        }
      : {
          variantId: i.variantId,
          sku: i.sku,
          name: i.name,
          price: i.price,
          stock: 12,
          imageUrl: asset(IMG),
        },
  );
  return set === "old" ? list(rows, { limit: 20 }) : data(rows);
}

function createdOrder(set: FixtureSet) {
  const subtotal = ITEMS[0] ? ITEMS[0].price : 0;
  if (set === "old") {
    return {
      id: "ord-new",
      invoiceNumber: "SO-202611-0006",
      orderDate: "2026-11-24",
      customerId: CUSTOMER.id,
      paymentMethod: "transfer",
      status: "pending",
      createdVia: "order_sales",
      shippingAddress: "Jl. Melati No. 8",
      shippingCity: "Bandung",
      shippingProvince: "Jawa Barat",
      shippingZipCode: "40115",
      shippingAmount: 150_000,
      note: null,
      totalAmount: subtotal,
      total: subtotal + 150_000,
      items: [
        {
          detailProductId: "var-1",
          sku: "SOFA001-GREY",
          productName: "Oslo Sofa - Grey",
          quantity: 1,
          unitPrice: subtotal,
          subtotal,
        },
      ],
    };
  }
  const base = detail("new", "pending") as Record<string, unknown>;
  return {
    ...base,
    id: "ord-new",
    invoiceNumber: "SO-202611-0006",
    orderDate: "2026-11-24",
    subtotal,
    total: subtotal + 150_000,
    note: null,
    items: [
      {
        id: "oi-new",
        sku: "SOFA001-GREY",
        productName: "Oslo Sofa",
        colorName: "Grey",
        unitPrice: subtotal,
        quantity: 1,
        lineTotal: subtotal,
        variantId: "var-1",
        imageUrl: asset(IMG),
        isPacked: false,
        unitCost: 2_000_000,
      },
    ],
  };
}

function scenario(set: FixtureSet, kind: "list" | "empty" | Status | "form") {
  const p = api(set);
  const o = set === "old" ? "order-sales" : "orders";
  const full = kind !== "empty";
  const status: Status =
    kind === "list" || kind === "empty" || kind === "form" ? "processing" : kind;
  return {
    [`GET ${p}/${o}`]: ok(list(full ? ORDERS.map((x) => listItem(set, x)) : [], { limit: 10 })),
    [`GET ${p}/${o}/stats`]: ok(data(full ? STATS : EMPTY_STATS)),
    [`GET ${p}/${o}/:id`]: ok(data(detail(set, status))),
    [`GET ${p}/${o}/invoice`]: ok(data([invoice(set)])),
    [`GET ${p}/${o}/shipping-label`]: ok(data([label(set)])),
    [`GET ${p}/${o}/product-variants`]: ok(variants(set)),
    [`GET ${p}/${o}/shipping-cost`]: ok(
      data(
        set === "old"
          ? { shippingCost: 150_000 }
          : { shippingCost: 150_000, courierCode: "jne", courierService: "reg" },
      ),
    ),
    [`POST ${p}/${o}`]: created(data(createdOrder(set))),
    [`GET ${p}/customers`]: ok(list(CUSTOMERS_LIST, { limit: 20 })),
  };
}

export function generateOrders(): void {
  both("orders-list", (set) => scenario(set, "list"));
  both("orders-empty", (set) => scenario(set, "empty"));
  both("order-pending", (set) => scenario(set, "pending"));
  both("order-processing", (set) => scenario(set, "processing"));
  both("order-completed", (set) => scenario(set, "completed"));
  both("order-cancelled", (set) => scenario(set, "cancelled"));
  both("order-sales-form", (set) => scenario(set, "form"));
}

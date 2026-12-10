import { api, both, data, type FixtureSet, ok } from "./lib";

// Waktu parity dibekukan 2026-12-01 (Selasa) -> minggu berjalan Senin 2026-11-30.
const DAYS = [
  ["2026-11-30", "monday"],
  ["2026-12-01", "tuesday"],
  ["2026-12-02", "wednesday"],
  ["2026-12-03", "thursday"],
  ["2026-12-04", "friday"],
  ["2026-12-05", "saturday"],
  ["2026-12-06", "sunday"],
] as const;

interface Item {
  id: string;
  invoiceNumber: string;
  status: "pending" | "processing" | "shipped";
  name: string;
  city: string;
  timeSlot: string | null;
}

const WEEK: Record<string, Item[]> = {
  "2026-11-30": [
    {
      id: "ord-1",
      invoiceNumber: "SO-202611-0001",
      status: "shipped",
      name: "Budi Santoso",
      city: "Bandung",
      timeSlot: "morning",
    },
  ],
  "2026-12-01": [
    {
      id: "ord-2",
      invoiceNumber: "SO-202611-0002",
      status: "processing",
      name: "Siti Rahma",
      city: "Jakarta Selatan",
      timeSlot: "afternoon",
    },
    {
      id: "ord-3",
      invoiceNumber: "SO-202611-0003",
      status: "pending",
      name: "Andi Wijaya",
      city: "Bekasi",
      timeSlot: null,
    },
  ],
  "2026-12-03": [
    {
      id: "ord-4",
      invoiceNumber: "SO-202611-0004",
      status: "pending",
      name: "Dewi Lestari",
      city: "Depok",
      timeSlot: "evening",
    },
  ],
};

const OVERDUE = [
  {
    id: "ord-9",
    date: "2026-11-27",
    daysOverdue: 4,
    invoiceNumber: "SO-202611-0009",
    status: "pending",
    name: "Rina Kusuma",
    city: "Tangerang",
  },
  {
    id: "ord-10",
    date: "2026-11-29",
    daysOverdue: 2,
    invoiceNumber: "SO-202611-0010",
    status: "processing",
    name: "Hadi Pranoto",
    city: "Bogor",
  },
];

function delivery(set: FixtureSet, i: Item) {
  const customer =
    set === "old"
      ? { id: `cus-${i.id}`, name: i.name, phone: "081234567890" }
      : { id: `cus-${i.id}`, name: i.name, phone: "081234567890" };
  return {
    id: i.id,
    invoiceNumber: i.invoiceNumber,
    status: i.status,
    customer,
    shippingDetail: {
      address: "Jl. Merdeka No. 1",
      city: i.city,
      province: "Jawa Barat",
      zipCode: "40115",
      timeSlot: i.timeSlot,
      notes: null,
      trackingNumber: null,
    },
  };
}

function overdue(set: FixtureSet, o: (typeof OVERDUE)[number]) {
  if (set === "old") {
    return {
      id: o.id,
      date: o.date,
      daysOverdue: o.daysOverdue,
      invoiceNumber: o.invoiceNumber,
      status: o.status,
      customer: { id: `cus-${o.id}`, name: o.name, phone: "081234567890" },
      city: o.city,
    };
  }
  return {
    ...delivery(set, {
      id: o.id,
      invoiceNumber: o.invoiceNumber,
      status: o.status as Item["status"],
      name: o.name,
      city: o.city,
      timeSlot: null,
    }),
    deliveryDate: o.date,
    daysOverdue: o.daysOverdue,
  };
}

function scenario(set: FixtureSet, kind: "full" | "empty") {
  const full = kind === "full";
  const p = api(set);
  const days = DAYS.map(([date, dayName]) => ({
    date,
    dayName: set === "old" ? dayName : dayName.charAt(0).toUpperCase() + dayName.slice(1),
    deliveries: full ? (WEEK[date] ?? []).map((i) => delivery(set, i)) : [],
  }));
  return {
    [`GET ${p}/deliveries/stats`]: ok(
      data(full ? { thisWeek: 4, overdue: 2 } : { thisWeek: 0, overdue: 0 }),
    ),
    [`GET ${p}/deliveries/overdue`]: ok(data(full ? OVERDUE.map((o) => overdue(set, o)) : [])),
    [`GET ${p}/deliveries`]: ok(
      data(set === "old" ? { date: { start: "2026-11-30", end: "2026-12-06" }, days } : days),
    ),
  };
}

export function generateDeliveries(): void {
  both("deliveries-full", (set) => scenario(set, "full"));
  both("deliveries-empty", (set) => scenario(set, "empty"));
}

import { describe, expect, it } from "bun:test";
import { adminCtx } from "../../../tests/helpers/contexts";
import { setupOrders } from "../../../tests/helpers/order-setup";
import { ConflictError, NotFoundError } from "../../domain/shared/errors";
import { NodeCsvCodec } from "../../infrastructure/csv/csv-codec";
import {
  CreateCustomerUseCase,
  CustomerStatsUseCase,
  ExportCustomersCsvUseCase,
  GetCustomerUseCase,
  ListCustomersUseCase,
  UpdateCustomerUseCase,
} from "./customer-use-cases";

async function setup() {
  const s = await setupOrders();
  const customers = s.access.customers;
  const ids = { next: () => crypto.randomUUID() };
  return {
    ...s,
    customers,
    create: new CreateCustomerUseCase({ customers, ids, clock: s.clock }),
    list: new ListCustomersUseCase({ customers, clock: s.clock }),
    get: new GetCustomerUseCase({ customers, orders: s.orders, clock: s.clock }),
    update: new UpdateCustomerUseCase({ customers }),
    stats: new CustomerStatsUseCase({ customers, clock: s.clock }),
    exportCsv: new ExportCustomersCsvUseCase({
      customers,
      clock: s.clock,
      csv: new NodeCsvCodec(),
    }),
  };
}

const input = { name: "Siti", email: "Siti@Example.com", phone: "081111111111" };
const days = (n: number) => n * 24 * 60 * 60 * 1000;

describe("CreateCustomerUseCase", () => {
  it("membuat customer dengan email lowercase, joined_at = sekarang, dan actor admin", async () => {
    const s = await setup();
    const created = await s.create.execute(input, adminCtx("a-1"));
    expect(created).toMatchObject({
      email: "siti@example.com",
      totalOrder: 0,
      lifetimeValue: 0,
      joinedAt: s.clock.now(),
      createdBy: "admin:a-1",
    });
  });

  it("email atau telepon duplikat ditolak 409", async () => {
    const s = await setup();
    await s.create.execute(input, adminCtx());
    await expect(
      s.create.execute({ ...input, email: "SITI@example.com", phone: "082222222222" }, adminCtx()),
    ).rejects.toThrow("email already exists");
    await expect(
      s.create.execute({ ...input, email: "lain@example.com" }, adminCtx()),
    ).rejects.toBeInstanceOf(ConflictError);
    await expect(
      s.create.execute({ ...input, email: "lain@example.com" }, adminCtx()),
    ).rejects.toThrow("phone already exists");
  });
});

describe("ListCustomersUseCase", () => {
  it("memuat segmen yang dihitung saat dibaca dan memfilter per segmen", async () => {
    const s = await setup();
    const now = s.clock.now();
    s.customers.seed({
      name: "Vip",
      email: "vip@x.com",
      phone: "0811",
      lifetimeValue: 150_000_000,
      joinedAt: new Date(now.getTime() - days(400)),
    });
    s.customers.seed({
      name: "Baru",
      email: "baru@x.com",
      phone: "0812",
      joinedAt: new Date(now.getTime() - days(5)),
    });
    s.customers.seed({
      name: "Biasa",
      email: "biasa@x.com",
      phone: "0813",
      joinedAt: new Date(now.getTime() - days(200)),
    });
    const all = await s.list.execute({ page: 1, limit: 20, sort: "name", dir: "asc" });
    expect(all.items.map((c) => [c.name, c.segment])).toEqual([
      ["Baru", "new"],
      ["Biasa", "regular"],
      ["Vip", "vip"],
    ]);
    const vip = await s.list.execute({ page: 1, limit: 20, segment: "vip" });
    expect(vip.items.map((c) => c.name)).toEqual(["Vip"]);
    const search = await s.list.execute({ page: 1, limit: 20, search: "BIA" });
    expect(search.total).toBe(1);
  });

  it("loyal kalau 3 order completed dalam 12 bulan", async () => {
    const s = await setup();
    const customer = s.customers.seed({
      name: "Setia",
      email: "setia@x.com",
      phone: "0814",
      joinedAt: new Date(s.clock.now().getTime() - days(300)),
    });
    for (let i = 0; i < 3; i++) {
      s.orders.orders.push({
        ...(await placeStub(s, customer.id)),
        id: `o-${i}`,
        invoiceNumber: `WEB-X-${i}`,
      });
    }
    const loyal = await s.list.execute({ page: 1, limit: 20, segment: "loyal" });
    expect(loyal.items.map((c) => c.name)).toEqual(["Setia"]);
  });

  it("urut dan paginasi sesuai sort", async () => {
    const s = await setup();
    for (const [i, ltv] of [30, 10, 20].entries()) {
      s.customers.seed({
        name: `C${i}`,
        email: `c${i}@x.com`,
        phone: `08${i}00000000`,
        lifetimeValue: ltv,
      });
    }
    const page = await s.list.execute({ page: 2, limit: 2, sort: "ltv", dir: "desc" });
    expect(page.items.map((c) => c.lifetimeValue)).toEqual([10]);
    expect(page.total).toBe(3);
  });
});

async function placeStub(s: Awaited<ReturnType<typeof setup>>, customerId: string) {
  const { result } = await placeCheckout(s);
  const order = s.orders.orders.find((o) => o.invoiceNumber === result.invoiceNumber);
  if (!order) throw new Error("fixture");
  s.orders.orders.splice(s.orders.orders.indexOf(order), 1);
  return { ...order, customerId, status: "completed" as const, orderDate: s.clock.now() };
}

async function placeCheckout(s: Awaited<ReturnType<typeof setup>>, userId: string | null = null) {
  const result = await s.checkout.execute(
    { ...s.buyer, userId, items: [{ sku: "KURSI-001-BLK", quantity: 1 }] },
    userId
      ? { actor: { kind: "user", id: userId }, requestId: "r" }
      : { actor: { kind: "guest", email: "budi@example.com" }, requestId: "r" },
  );
  return { result };
}

describe("GetCustomerUseCase", () => {
  it("detail dengan segmen, rata-rata order, dan order customer terbaru dulu", async () => {
    const s = await setup();
    const customer = s.customers.seed({
      name: "Dewi",
      email: "dewi@x.com",
      phone: "0815",
      totalOrder: 2,
      lifetimeValue: 1_000_001,
    });
    const { result } = await placeCheckout(s, "u-9");
    const order = s.orders.orders.find((o) => o.invoiceNumber === result.invoiceNumber);
    if (order) order.customerId = customer.id;
    const detail = await s.get.execute({ id: customer.id, ordersPage: 1 });
    expect(detail.customer.segment).toBe("new");
    expect(detail.orders.total).toBe(1);
    expect(detail.orders.items[0]?.order.invoiceNumber).toBe(result.invoiceNumber);
  });

  it("404 kalau tidak ada", async () => {
    const s = await setup();
    await expect(s.get.execute({ id: "nope", ordersPage: 1 })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});

describe("UpdateCustomerUseCase", () => {
  it("memperbarui sebagian field, email lowercase, catatan kosong menjadi null", async () => {
    const s = await setup();
    const c = await s.create.execute(input, adminCtx());
    const updated = await s.update.execute(
      { id: c.id, name: "Siti A", email: "NEW@x.com", internalNotes: "vip" },
      adminCtx("a-2"),
    );
    expect(updated).toMatchObject({
      name: "Siti A",
      email: "new@x.com",
      internalNotes: "vip",
      updatedBy: "admin:a-2",
    });
    const cleared = await s.update.execute({ id: c.id, internalNotes: "  " }, adminCtx());
    expect(cleared.internalNotes).toBeNull();
  });

  it("duplikat milik customer lain ditolak, milik sendiri boleh", async () => {
    const s = await setup();
    const a = await s.create.execute(input, adminCtx());
    await s.create.execute(
      { name: "Budi", email: "budi@x.com", phone: "083333333333" },
      adminCtx(),
    );
    await expect(s.update.execute({ id: a.id, email: "budi@x.com" }, adminCtx())).rejects.toThrow(
      "email already exists",
    );
    await expect(s.update.execute({ id: a.id, phone: "083333333333" }, adminCtx())).rejects.toThrow(
      "phone already exists",
    );
    expect((await s.update.execute({ id: a.id, email: a.email }, adminCtx())).id).toBe(a.id);
  });

  it("404 kalau tidak ada", async () => {
    const s = await setup();
    await expect(s.update.execute({ id: "nope", name: "X" }, adminCtx())).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});

describe("statistik dan export", () => {
  it("stats: total, vip, baru bulan ini, rata-rata ltv", async () => {
    const s = await setup();
    const now = s.clock.now();
    s.customers.seed({
      name: "A",
      email: "a@x.com",
      phone: "1",
      lifetimeValue: 200_000_000,
      joinedAt: new Date(now.getTime() - days(90)),
    });
    s.customers.seed({
      name: "B",
      email: "b@x.com",
      phone: "2",
      lifetimeValue: 100,
      joinedAt: now,
    });
    expect(await s.stats.execute()).toEqual({
      totalCustomers: 2,
      vipCustomers: 1,
      newThisMonth: 1,
      avgLifetimeValue: 100_000_050,
    });
  });

  it("export csv memuat kolom persis lama", async () => {
    const s = await setup();
    s.customers.seed({
      name: "A",
      email: "a@x.com",
      phone: "1",
      totalOrder: 2,
      lifetimeValue: 1001,
    });
    const csv = await s.exportCsv.execute();
    const [header, row] = csv.trim().split("\n");
    expect(header).toBe(
      "name,email,phone,total_order,lifetime_value,average_order,customer_segment,joined_at",
    );
    expect(row).toStartWith("A,a@x.com,1,2,1001,501,new,");
  });
});

describe("integrasi order", () => {
  it("checkout user login pertama membuat customer, checkout kedua memakai yang sama", async () => {
    const s = await setup();
    await placeCheckout(s, "u-1");
    await placeCheckout(s, "u-1");
    expect(s.customers.rows).toHaveLength(1);
    expect(s.customers.rows[0]).toMatchObject({
      userId: "u-1",
      email: "budi@example.com",
      createdBy: "user:u-1",
    });
    const customerId = s.customers.rows[0]?.id ?? "missing";
    expect(s.orders.orders.map((o) => o.customerId)).toEqual([customerId, customerId]);
  });

  it("guest tidak membuat customer", async () => {
    const s = await setup();
    await placeCheckout(s, null);
    expect(s.customers.rows).toHaveLength(0);
    expect(s.orders.orders[0]?.customerId).toBeNull();
  });

  it("menautkan customer tanpa akun: email dulu, lalu telepon", async () => {
    const s = await setup();
    const byEmail = s.customers.seed({ name: "Budi", email: "budi@example.com", phone: "0899" });
    await placeCheckout(s, "u-1");
    expect(s.customers.rows).toHaveLength(1);
    expect(byEmail.userId).toBe("u-1");

    const s2 = await setup();
    const byPhone = s2.customers.seed({ name: "Lama", email: "lama@x.com", phone: "081234567890" });
    await placeCheckout(s2, "u-2");
    expect(s2.customers.rows).toHaveLength(1);
    expect(byPhone.userId).toBe("u-2");
  });

  it("email milik customer yang sudah tertaut ke akun lain: order tetap dibuat tanpa customer", async () => {
    const s = await setup();
    s.customers.seed({ name: "Budi", email: "budi@example.com", phone: "0899", userId: "u-lain" });
    await placeCheckout(s, "u-1");
    expect(s.customers.rows).toHaveLength(1);
    expect(s.orders.orders[0]?.customerId).toBeNull();
  });

  it("order menjadi completed memperbarui statistik customer sekali", async () => {
    const s = await setup();
    const { result } = await placeCheckout(s, "u-1");
    await s.notify.execute(s.notification(result.invoiceNumber, result.total, "settlement"), {
      actor: { kind: "system" },
      requestId: "hook",
    });
    const order = s.orders.orders[0];
    if (!order) throw new Error("fixture");
    await s.updateStatus.execute({ id: order.id, status: "processing" }, adminCtx());
    await s.updateStatus.execute(
      { id: order.id, status: "shipped", trackingNumber: "JNE1" },
      adminCtx(),
    );
    expect(s.customers.rows[0]).toMatchObject({ totalOrder: 0, lifetimeValue: 0 });
    await s.updateStatus.execute({ id: order.id, status: "completed" }, adminCtx("a-7"));
    expect(s.customers.rows[0]).toMatchObject({
      totalOrder: 1,
      lifetimeValue: result.total,
      lastOrderAt: order.orderDate,
    });
    await expect(
      s.updateStatus.execute({ id: order.id, status: "completed" }, adminCtx()),
    ).rejects.toThrow();
    expect(s.customers.rows[0]?.totalOrder).toBe(1);
  });
});

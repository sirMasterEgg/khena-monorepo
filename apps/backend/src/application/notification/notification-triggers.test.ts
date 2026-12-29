import { describe, expect, it } from "bun:test";
import { FakeClock } from "../../../tests/fakes/fake-clock";
import { FakeFileTypeDetector } from "../../../tests/fakes/fake-file-type-detector";
import { InMemoryLogger } from "../../../tests/fakes/in-memory-logger";
import { InMemoryPrivateFileStorage } from "../../../tests/fakes/in-memory-private-file-storage";
import { adminCtx } from "../../../tests/helpers/contexts";
import { createFakeAccess } from "../../../tests/helpers/fake-access";
import { type OrderSetup, setupOrders } from "../../../tests/helpers/order-setup";
import { ApplyToJobUseCase } from "../career/career-use-cases";
import {
  CreateLeadUseCase,
  SubmitInquiryUseCase,
  SubscribeNewsletterUseCase,
} from "../inquiry/inquiry-use-cases";
import type { ActionContext } from "../shared/action-context";

const guest: ActionContext = {
  actor: { kind: "guest", email: "budi@example.com" },
  requestId: "req-12345678",
};
const midtrans: ActionContext = {
  actor: { kind: "webhook", provider: "midtrans" },
  requestId: "req-12345678",
};

/** Isi notifikasi tanpa id acak dan waktu. */
const published = (access: ReturnType<typeof createFakeAccess>) =>
  access.notifications.rows.map(({ id: _id, createdAt: _at, ...rest }) => rest);

function setupPublic() {
  const access = createFakeAccess();
  let counter = 0;
  const ids = { next: () => `nid-${++counter}` };
  const deps = {
    storage: new InMemoryPrivateFileStorage(),
    detector: new FakeFileTypeDetector(),
    logger: new InMemoryLogger(),
    ids,
    uow: access.uow,
  };
  return {
    access,
    submit: new SubmitInquiryUseCase({ ...deps, clock: new FakeClock() }),
    apply: new ApplyToJobUseCase({ ...deps, jobs: access.jobs }),
    lead: new CreateLeadUseCase({ uow: access.uow, ids }),
    subscribe: new SubscribeNewsletterUseCase({ uow: access.uow, ids }),
  };
}

const buy = (s: OrderSetup, sku: string, quantity: number) =>
  s.checkout.execute({ ...s.buyer, userId: null, items: [{ sku, quantity }] }, guest);

describe("pemicu notifikasi: order dibayar", () => {
  it("webhook paid membuat satu order_paid; notifikasi ganda tidak menambah", async () => {
    const s = await setupOrders();
    const order = await buy(s, "KURSI-001-BLK", 1);
    expect(published(s.access)).toEqual([]);
    const paid = s.notification(order.invoiceNumber, order.total, "settlement");
    await s.notify.execute(paid, midtrans);
    await s.notify.execute(paid, midtrans);
    expect(published(s.access)).toEqual([
      {
        type: "order_paid",
        requiredPermission: "order.read",
        title: "New paid order",
        body: `${order.invoiceNumber} from Budi`,
        link: `/orders/${order.orderId}`,
        createdBy: "midtrans",
      },
    ]);
  });

  it("pembayaran gagal/kedaluwarsa tidak membuat notifikasi", async () => {
    const s = await setupOrders();
    const order = await buy(s, "KURSI-001-BLK", 1);
    await s.notify.execute(s.notification(order.invoiceNumber, order.total, "expire"), midtrans);
    expect(published(s.access)).toEqual([]);
  });
});

describe("pemicu notifikasi: stok", () => {
  it("checkout yang menghabiskan stok (1 → 0) membuat stock_out", async () => {
    const s = await setupOrders();
    await buy(s, "KURSI-001-BLK", 19);
    expect(published(s.access)).toEqual([]);
    await buy(s, "KURSI-001-BLK", 1);
    expect(published(s.access)).toEqual([
      {
        type: "stock_out",
        requiredPermission: "stock.read",
        title: "Out of stock",
        body: "Kursi Gamma (KURSI-001-BLK) is out of stock",
        link: "/stocks",
        createdBy: "guest:budi@example.com",
      },
    ]);
  });

  it("adjust 10 → 4 dengan batas 5 membuat stock_low; turun lagi dan restock 0 → 10 tidak", async () => {
    const s = await setupOrders();
    const product = s.store.products.find((p) => p.name === "Kursi Gamma");
    if (!product) throw new Error("fixture");
    product.minStockAlert = 5;
    const adjust = (quantity: number) =>
      s.adjustStock.execute(
        { variantId: s.kursiBlk.id, quantity, note: "koreksi stok" },
        adminCtx(),
      );

    await adjust(-10); // 20 → 10
    expect(published(s.access)).toEqual([]);
    await adjust(-6); // 10 → 4
    expect(published(s.access)).toEqual([
      {
        type: "stock_low",
        requiredPermission: "stock.read",
        title: "Stock running low",
        body: "Kursi Gamma (KURSI-001-BLK): 4 left",
        link: "/stocks",
        createdBy: "admin:admin-1",
      },
    ]);
    await adjust(-1); // 4 → 3: sudah di bawah batas
    expect(published(s.access)).toHaveLength(1);
    await adjust(-3); // 3 → 0
    expect(published(s.access).map((n) => n.type)).toEqual(["stock_low", "stock_out"]);
    await adjust(10); // restock
    expect(published(s.access)).toHaveLength(2);
  });

  it("checkout yang gagal tidak membuat notifikasi", async () => {
    const s = await setupOrders();
    const error = await buy(s, "KURSI-001-BLK", 21).catch((e: unknown) => e);
    expect((error as Error).message).toBe("insufficient stock for KURSI-001-BLK");
    expect(published(s.access)).toEqual([]);
  });
});

describe("pemicu notifikasi: form publik", () => {
  it("pesan kontak membuat inquiry_received dengan tautan ke pesannya", async () => {
    const s = setupPublic();
    const { id } = await s.submit.execute(
      {
        name: "Budi",
        email: "budi@example.com",
        phone: "0812",
        subject: "Tanya sofa",
        message: "Halo",
      },
      guest,
    );
    expect(published(s.access)).toEqual([
      {
        type: "inquiry_received",
        requiredPermission: "inquiry.read",
        title: "New contact message",
        body: "Budi: Tanya sofa",
        link: `/messages/${id}`,
        createdBy: "guest:budi@example.com",
      },
    ]);
  });

  it("lamaran menyebut judul lowongan; tanpa lowongan menjadi general application", async () => {
    const s = setupPublic();
    const department = s.access.departments.seed("Desain");
    const employmentType = s.access.employmentTypes.seed("Full-time");
    const jobId = crypto.randomUUID();
    await s.access.jobs.create(
      {
        id: jobId,
        title: "Furniture Designer",
        slug: "furniture-designer",
        departmentId: department.id,
        employmentTypeId: employmentType.id,
        location: "Jakarta",
        status: "open",
        roleDescription: "x",
        requirements: "y",
        benefits: null,
      },
      { kind: "system" },
    );
    const applicant = { name: "Sari", email: "sari@example.com", phone: "0812" };
    await s.apply.execute({ ...applicant, jobId }, guest);
    await s.apply.execute(applicant, guest);
    expect(published(s.access)).toEqual(
      ["Sari applied for Furniture Designer", "Sari sent a general application"].map((body) => ({
        type: "application_received",
        requiredPermission: "applicant.read",
        title: "New job application",
        body,
        link: "/applications",
        createdBy: "guest:budi@example.com",
      })),
    );
  });

  it("permintaan katalog membuat lead_received", async () => {
    const s = setupPublic();
    await s.lead.execute(
      {
        firstName: "Ana",
        lastName: "Putri",
        email: "ana@example.com",
        country: "Indonesia",
        industry: "Hospitality",
        marketingConsent: false,
        privacyConsent: true,
      },
      guest,
    );
    expect(s.access.leads.rows).toHaveLength(1);
    expect(published(s.access)).toEqual([
      {
        type: "lead_received",
        requiredPermission: "lead.read",
        title: "New catalogue request",
        body: "Ana Putri (Hospitality)",
        link: "/newsletter",
        createdBy: "guest:budi@example.com",
      },
    ]);
  });

  it("email yang sama dua kali hanya satu newsletter_subscribed", async () => {
    const s = setupPublic();
    expect(await s.subscribe.execute({ email: "Ana@Example.com" }, guest)).toEqual({
      created: true,
    });
    expect(await s.subscribe.execute({ email: "ana@example.com" }, guest)).toEqual({
      created: false,
    });
    expect(published(s.access)).toEqual([
      {
        type: "newsletter_subscribed",
        requiredPermission: "newsletter.read",
        title: "New newsletter subscriber",
        body: "ana@example.com",
        link: "/newsletter",
        createdBy: "guest:budi@example.com",
      },
    ]);
  });
});

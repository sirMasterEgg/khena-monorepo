import { describe, expect, it } from "bun:test";
import { FakeClock } from "../../../tests/fakes/fake-clock";
import { setupCatalog } from "../../../tests/helpers/catalog-setup";
import { adminCtx } from "../../../tests/helpers/contexts";
import { ConflictError, NotFoundError } from "../../domain/shared/errors";
import {
  CreatePurchaseOrderDraftUseCase,
  CreatePurchaseOrderUseCase,
  DeletePurchaseOrderUseCase,
  GetPurchaseOrderUseCase,
  ListPurchaseOrdersUseCase,
  PurchaseOrderStatsUseCase,
  UpdatePurchaseOrderUseCase,
} from "./purchase-order-use-cases";
import { DeleteSupplierUseCase } from "./supplier-use-cases";

function setup() {
  const s = setupCatalog();
  const { access } = s;
  const product = access.products.seed({ categoryId: s.sofa.id, name: "Kursi", baseSku: "KRS" });
  const a = access.variants.seed({ productId: product.id, sku: "KRS-A", capitalPrice: 10 });
  const b = access.variants.seed({ productId: product.id, sku: "KRS-B" });
  const supplier = access.suppliers.seed({ name: "CV Kayu" });
  let n = 0;
  const ids = { next: () => `po-id-${++n}` };
  const clock = new FakeClock(new Date("2026-12-09T10:00:00.000Z"));
  const deps = { ids, uow: access.uow };
  const stockOf = async (id: string) => (await access.stock.balances([id])).get(id) ?? 0;
  const body = (extra: Record<string, unknown> = {}) => ({
    supplierId: supplier.id,
    orderDate: "2026-12-05",
    products: [
      { variantId: a.id, quantity: 4, unitCost: 1000 },
      { variantId: b.id, quantity: 2, unitCost: 500 },
    ],
    ...extra,
  });
  return {
    s,
    access,
    a,
    b,
    supplier,
    body,
    stockOf,
    create: new CreatePurchaseOrderUseCase(deps),
    draft: new CreatePurchaseOrderDraftUseCase(deps),
    update: new UpdatePurchaseOrderUseCase({ ...deps, clock }),
    remove: new DeletePurchaseOrderUseCase({ uow: access.uow }),
    get: new GetPurchaseOrderUseCase({ purchaseOrders: access.purchaseOrders }),
    list: new ListPurchaseOrdersUseCase({ purchaseOrders: access.purchaseOrders }),
    stats: new PurchaseOrderStatsUseCase({
      purchaseOrders: access.purchaseOrders,
      suppliers: access.suppliers,
    }),
    deleteSupplier: new DeleteSupplierUseCase({
      suppliers: access.suppliers,
      purchaseOrders: access.purchaseOrders,
    }),
  };
}

describe("CreatePurchaseOrderUseCase", () => {
  it("membuat PO ordered dengan total dihitung backend, nomor berurutan per bulan, dan actor", async () => {
    const t = setup();
    const first = await t.create.execute(t.body(), adminCtx("a-1"));
    expect(first).toMatchObject({
      invoiceNumber: "PO-202612-0001",
      status: "ordered",
      totalAmount: 5000,
      supplierName: "CV Kayu",
      createdBy: "admin:a-1",
    });
    expect(first.items).toHaveLength(2);
    const second = await t.create.execute(t.body(), adminCtx());
    expect(second.invoiceNumber).toBe("PO-202612-0002");
    const nextMonth = await t.create.execute(t.body({ orderDate: "2027-01-02" }), adminCtx());
    expect(nextMonth.invoiceNumber).toBe("PO-202701-0001");
  });

  it("menolak supplier/varian tidak ada, item kosong atau dobel, qty/harga salah, tanggal salah", async () => {
    const t = setup();
    await expect(t.create.execute(t.body({ supplierId: "x" }), adminCtx())).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(
      t.create.execute(
        t.body({ products: [{ variantId: "nope", quantity: 1, unitCost: 1 }] }),
        adminCtx(),
      ),
    ).rejects.toThrow("product not found");
    await expect(t.create.execute(t.body({ products: [] }), adminCtx())).rejects.toThrow(
      "products must not be empty",
    );
    await expect(
      t.create.execute(
        t.body({
          products: [
            { variantId: t.a.id, quantity: 1, unitCost: 1 },
            { variantId: t.a.id, quantity: 1, unitCost: 1 },
          ],
        }),
        adminCtx(),
      ),
    ).rejects.toThrow("duplicate product in items");
    await expect(
      t.create.execute(
        t.body({ products: [{ variantId: t.a.id, quantity: 0, unitCost: 1 }] }),
        adminCtx(),
      ),
    ).rejects.toThrow("invalid quantity");
    await expect(
      t.create.execute(t.body({ expectedDeliveryDate: "2026-12-01" }), adminCtx()),
    ).rejects.toThrow("expected delivery date must not be before order date");
  });

  it("draft boleh tanpa item dan berstatus draft", async () => {
    const t = setup();
    const draft = await t.draft.execute(
      { supplierId: t.supplier.id, orderDate: "2026-12-05" },
      adminCtx(),
    );
    expect(draft).toMatchObject({ status: "draft", totalAmount: 0, items: [] });
  });
});

describe("UpdatePurchaseOrderUseCase", () => {
  it("received menambah stok tepat sekali (ledger purchase_order + unit_cost) dan PATCH kedua ditolak", async () => {
    const t = setup();
    const po = await t.create.execute(t.body(), adminCtx());
    const received = await t.update.execute({ id: po.id, status: "received" }, adminCtx("a-7"));
    expect(received.status).toBe("received");
    expect(received.receivedAt).toEqual(new Date("2026-12-09T10:00:00.000Z"));
    expect(await t.stockOf(t.a.id)).toBe(4);
    expect(await t.stockOf(t.b.id)).toBe(2);
    expect(t.s.store.movements.filter((m) => m.reason === "purchase_order")).toMatchObject([
      {
        variantId: t.a.id,
        quantity: 4,
        unitCost: 1000,
        referenceId: po.id,
        createdBy: "admin:a-7",
      },
      { variantId: t.b.id, quantity: 2, unitCost: 500, referenceId: po.id },
    ]);
    // capital_price varian TIDAK diubah (service lama tidak melakukannya).
    expect(t.s.store.variants.find((v) => v.id === t.a.id)?.capitalPrice).toBe(10);
    expect(t.access.purchaseOrders.locked).toContain(po.id);

    await expect(t.update.execute({ id: po.id, status: "received" }, adminCtx())).rejects.toThrow(
      "invalid status transition",
    );
    expect(await t.stockOf(t.a.id)).toBe(4);
  });

  it("draft → ordered butuh item; ordered → cancelled tidak menyentuh stok", async () => {
    const t = setup();
    const draft = await t.draft.execute(
      { supplierId: t.supplier.id, orderDate: "2026-12-05" },
      adminCtx(),
    );
    await expect(t.update.execute({ id: draft.id, status: "ordered" }, adminCtx())).rejects.toThrow(
      "draft must have at least one product before ordering",
    );
    const ordered = await t.update.execute(
      { id: draft.id, status: "ordered", products: t.body().products },
      adminCtx(),
    );
    expect(ordered).toMatchObject({ status: "ordered", totalAmount: 5000 });
    const cancelled = await t.update.execute({ id: draft.id, status: "cancelled" }, adminCtx());
    expect(cancelled.status).toBe("cancelled");
    expect(await t.stockOf(t.a.id)).toBe(0);
  });

  it("mengganti item menghitung ulang total; status sama pada ordered dianggap edit biasa", async () => {
    const t = setup();
    const po = await t.create.execute(t.body(), adminCtx());
    const edited = await t.update.execute(
      {
        id: po.id,
        status: "ordered",
        note: "  revisi ",
        products: [{ variantId: t.b.id, quantity: 10, unitCost: 100 }],
      },
      adminCtx(),
    );
    expect(edited).toMatchObject({ status: "ordered", totalAmount: 1000, note: "revisi" });
    expect(edited.items.map((i) => i.sku)).toEqual(["KRS-B"]);
  });

  it("menolak edit isi setelah received/cancelled dan transisi tidak sah, 404 bila tak ada", async () => {
    const t = setup();
    const po = await t.create.execute(t.body(), adminCtx());
    await expect(t.update.execute({ id: po.id, status: "draft" }, adminCtx())).rejects.toThrow(
      "invalid status transition",
    );
    await t.update.execute({ id: po.id, status: "received" }, adminCtx());
    await expect(t.update.execute({ id: po.id, note: "x" }, adminCtx())).rejects.toThrow(
      "purchase order can no longer be edited",
    );
    await expect(t.update.execute({ id: "nope", note: "x" }, adminCtx())).rejects.toBeInstanceOf(
      NotFoundError,
    );
    const other = await t.create.execute(t.body(), adminCtx());
    await expect(
      t.update.execute({ id: other.id, supplierId: "x" }, adminCtx()),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("Delete, list, stats, dan supplier", () => {
  it("received tidak bisa dihapus (409); lainnya soft delete dengan actor", async () => {
    const t = setup();
    const received = await t.create.execute(t.body(), adminCtx());
    await t.update.execute({ id: received.id, status: "received" }, adminCtx());
    await expect(t.remove.execute({ id: received.id }, adminCtx())).rejects.toBeInstanceOf(
      ConflictError,
    );
    const ordered = await t.create.execute(t.body(), adminCtx());
    await t.remove.execute({ id: ordered.id }, adminCtx("a-4"));
    expect(t.access.purchaseOrders.rows.find((r) => r.id === ordered.id)?.deletedBy).toBe(
      "admin:a-4",
    );
    await expect(t.get.execute({ id: ordered.id })).rejects.toBeInstanceOf(NotFoundError);
  });

  it("list memfilter status dan pencarian; stats menghitung PO ordered", async () => {
    const t = setup();
    await t.create.execute(t.body(), adminCtx());
    const second = await t.create.execute(t.body(), adminCtx());
    await t.update.execute({ id: second.id, status: "received" }, adminCtx());
    expect((await t.list.execute({ page: 1, limit: 20 })).total).toBe(2);
    const ordered = await t.list.execute({ page: 1, limit: 20, status: "ordered" });
    expect(ordered.items).toMatchObject([{ totalItems: 2, totalAmount: 5000 }]);
    expect((await t.list.execute({ page: 1, limit: 20, search: "kayu" })).total).toBe(2);
    expect(await t.stats.execute()).toEqual({ onOrder: 1, onOrderValue: 5000, totalSuppliers: 1 });
  });

  it("supplier yang punya PO tidak bisa dihapus", async () => {
    const t = setup();
    const po = await t.create.execute(t.body(), adminCtx());
    await expect(t.deleteSupplier.execute({ id: t.supplier.id }, adminCtx())).rejects.toThrow(
      "supplier still has purchase orders",
    );
    await t.remove.execute({ id: po.id }, adminCtx());
    expect(await t.deleteSupplier.execute({ id: t.supplier.id }, adminCtx())).toEqual({
      id: t.supplier.id,
    });
  });
});

import { afterAll, describe, expect, it } from "bun:test";
import { createIntegrationContext, unique } from "../../../../tests/helpers/int-context";
import { createProductFixture } from "../../../../tests/helpers/int-fixtures";
import { rejectionOf } from "../../../../tests/helpers/rejection";
import {
  CreatePurchaseOrderUseCase,
  DeletePurchaseOrderUseCase,
  UpdatePurchaseOrderUseCase,
} from "../../../application/purchasing/purchase-order-use-cases";
import { SystemClock } from "../../system/system-clock";
import { UuidV7IdGenerator } from "../../system/uuid-v7-id-generator";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());
const ids = new UuidV7IdGenerator();
const action = { actor: ctx.actor, requestId: "int-test" };
const create = new CreatePurchaseOrderUseCase({ ids, uow: ctx.uow });
const update = new UpdatePurchaseOrderUseCase({ ids, uow: ctx.uow, clock: new SystemClock() });
const remove = new DeletePurchaseOrderUseCase({ uow: ctx.uow });

async function fixture() {
  const { variants } = await createProductFixture(ctx, { variants: [{ price: 1000 }] });
  const supplier = await ctx.repos.suppliers.create(
    {
      id: Bun.randomUUIDv7(),
      name: `Supplier ${unique()}`,
      contactPerson: null,
      phone: null,
      email: null,
      note: null,
    },
    ctx.actor,
  );
  const [variant] = variants;
  if (!variant) throw new Error("fixture");
  return { variant, supplier };
}

describe("purchase order (DB)", () => {
  it("membuat PO dengan nomor berurutan, item ber-join varian, dan total", async () => {
    const { variant, supplier } = await fixture();
    const body = {
      supplierId: supplier.id,
      orderDate: "2031-03-10",
      products: [{ variantId: variant.id, quantity: 3, unitCost: 2500 }],
    };
    const first = await create.execute(body, action);
    const second = await create.execute(body, action);
    const n1 = Number(first.invoiceNumber.slice(-4));
    expect(first.invoiceNumber).toMatch(/^PO-203103-\d{4}$/);
    expect(Number(second.invoiceNumber.slice(-4))).toBe(n1 + 1);
    expect(first).toMatchObject({
      totalAmount: 7500,
      status: "ordered",
      supplierName: supplier.name,
    });
    expect(first.items[0]).toMatchObject({ sku: variant.sku, quantity: 3, unitCost: 2500 });

    const listed = await ctx.repos.purchaseOrders.list({
      page: 1,
      limit: 10,
      search: supplier.name,
    });
    expect(listed.total).toBe(2);
    expect(listed.items[0]?.totalItems).toBe(1);
    expect(await ctx.repos.purchaseOrders.countBySupplier(supplier.id)).toBe(2);
  });

  it("dua PATCH received bersamaan: stok bertambah tepat sekali", async () => {
    const { variant, supplier } = await fixture();
    const po = await create.execute(
      {
        supplierId: supplier.id,
        orderDate: "2031-03-11",
        products: [{ variantId: variant.id, quantity: 5, unitCost: 900 }],
      },
      action,
    );
    const attempt = () => update.execute({ id: po.id, status: "received" }, action);
    const results = await Promise.allSettled([attempt(), attempt()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected");
    expect(rejected?.status === "rejected" && String(rejected.reason)).toContain(
      "invalid status transition",
    );
    expect((await ctx.repos.stock.balances([variant.id])).get(variant.id)).toBe(5);
    expect((await rejectionOf(remove.execute({ id: po.id }, action))).message).toContain(
      "received purchase order cannot be deleted",
    );
  });

  it("hapus PO ordered: soft delete PO dan itemnya", async () => {
    const { variant, supplier } = await fixture();
    const po = await create.execute(
      {
        supplierId: supplier.id,
        orderDate: "2031-03-12",
        products: [{ variantId: variant.id, quantity: 1, unitCost: 1 }],
      },
      action,
    );
    await remove.execute({ id: po.id }, action);
    expect(await ctx.repos.purchaseOrders.findById(po.id)).toBeNull();
    expect(await ctx.repos.purchaseOrders.countBySupplier(supplier.id)).toBe(0);
  });
});

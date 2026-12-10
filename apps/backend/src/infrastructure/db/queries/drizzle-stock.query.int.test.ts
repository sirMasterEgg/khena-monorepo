import { afterAll, describe, expect, it } from "bun:test";
import { sql } from "drizzle-orm";
import { createIntegrationContext } from "../../../../tests/helpers/int-context";
import { createProductFixture } from "../../../../tests/helpers/int-fixtures";
import { AdjustStockBySkuUseCase } from "../../../application/catalog/stock-sku-use-cases";
import { UuidV7IdGenerator } from "../../system/uuid-v7-id-generator";
import { DrizzleStockQuery } from "./drizzle-stock.query";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());
const query = new DrizzleStockQuery(ctx.db);

const move = (
  variantId: string,
  quantity: number,
  reason: "initial" | "adjustment" = "initial",
) => ({
  id: Bun.randomUUIDv7(),
  variantId,
  quantity,
  reason,
  referenceId: null,
  note: null,
});

/** Semua halaman: DB test dipakai bersama, jumlah varian habis stok terus bertambah antar test. */
async function reorderRows() {
  const items = [];
  for (let page = 1; ; page += 1) {
    const result = await query.listReorder({ page, limit: 100 });
    items.push(...result.items);
    if (items.length >= result.total) return items;
  }
}

describe("DrizzleStockQuery (DB)", () => {
  it("reorder list: OUT_OF_STOCK vs RUNNING_LOW mengikuti min_stock_alert produk", async () => {
    const { product, variants } = await createProductFixture(ctx, {
      variants: [{ price: 1000 }, { price: 1000 }, { price: 1000 }],
    });
    await ctx.db.execute(sql`update products set min_stock_alert = 5 where id = ${product.id}`);
    const [low, ok, none] = variants;
    if (!low || !ok || !none) throw new Error("fixture");
    await ctx.repos.stock.append(
      [move(low.id, 4), move(ok.id, 9)], // 4 <= 5 low, 9 aman, none = 0 habis
      ctx.actor,
    );
    const rows = await reorderRows();
    const mine = rows.filter((r) => [low.id, ok.id, none.id].includes(r.variantId));
    expect(mine.map((r) => [r.sku, r.status, r.stock, r.minAlert])).toEqual([
      [none.sku, "OUT_OF_STOCK", 0, 5],
      [low.sku, "RUNNING_LOW", 4, 5],
    ]);

    const outOnly = await query.listReorder({ page: 1, limit: 100, status: "OUT_OF_STOCK" });
    expect(outOnly.items.every((r) => r.status === "OUT_OF_STOCK")).toBe(true);
    expect(outOnly.items.some((r) => r.variantId === none.id)).toBe(true);
    const lowOnly = await query.listReorder({ page: 1, limit: 100, status: "RUNNING_LOW" });
    expect(lowOnly.items.some((r) => r.variantId === low.id)).toBe(true);
    expect(lowOnly.items.some((r) => r.variantId === none.id)).toBe(false);
  });

  it("stats, aktivitas, dan status sku konsisten dengan ledger", async () => {
    const before = await query.stats();
    const { variants } = await createProductFixture(ctx);
    const [variant] = variants;
    if (!variant) throw new Error("fixture");
    await ctx.repos.stock.append(
      [move(variant.id, 7), move(variant.id, -2, "adjustment")],
      ctx.actor,
    );
    const after = await query.stats();
    expect(after.totalSku).toBe(before.totalSku + 1);
    expect(after.totalInventory).toBe(before.totalInventory + 5);
    expect(after.totalUpdatesToday).toBe(before.totalUpdatesToday + 2);

    const status = await query.findVariantStatusBySku(variant.sku);
    expect(status).toMatchObject({ id: variant.id, stock: 5, colorName: null });
    expect(await query.findVariantStatusBySku("TIDAK-ADA")).toBeNull();

    const adjustments = await query.listActivity({ page: 1, limit: 100, source: "ADJUSTMENT" });
    expect(adjustments.items.every((r) => r.reason === "adjustment")).toBe(true);
    expect(adjustments.items.some((r) => r.sku === variant.sku && r.quantity === -2)).toBe(true);
    const system = await query.listActivity({ page: 1, limit: 100, source: "SYSTEM" });
    expect(system.items.every((r) => r.reason !== "adjustment")).toBe(true);
  });

  it("unit_cost terisi capital_price varian saat baris ledger dibuat, atau nilai eksplisit", async () => {
    const { variants } = await createProductFixture(ctx);
    const [variant] = variants;
    if (!variant) throw new Error("fixture");
    await ctx.db.execute(
      sql`update product_variants set capital_price = 1234 where id = ${variant.id}`,
    );
    const auto = move(variant.id, 1);
    const explicit = { ...move(variant.id, 1), unitCost: 999 };
    await ctx.repos.stock.append([auto, explicit], ctx.actor);
    const rows = await ctx.db.execute<
      { id: string; unit_cost: string | null } & Record<string, unknown>
    >(sql`select id, unit_cost from stock_movements where variant_id = ${variant.id}`);
    const byId = new Map(rows.rows.map((r) => [r.id, Number(r.unit_cost)]));
    expect(byId.get(auto.id)).toBe(1234);
    expect(byId.get(explicit.id)).toBe(999);
  });

  it("dua decrease bersamaan pada stok 1: hanya satu yang berhasil", async () => {
    const { variants } = await createProductFixture(ctx);
    const [variant] = variants;
    if (!variant) throw new Error("fixture");
    await ctx.repos.stock.append([move(variant.id, 1)], ctx.actor);
    const useCase = new AdjustStockBySkuUseCase({ ids: new UuidV7IdGenerator(), uow: ctx.uow });
    const attempt = () =>
      useCase.execute(
        { sku: variant.sku, adjustmentType: "decrease", quantity: 1 },
        { actor: ctx.actor, requestId: "int-test" },
      );
    const results = await Promise.allSettled([attempt(), attempt()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected");
    expect(rejected?.status === "rejected" && String(rejected.reason)).toContain(
      `insufficient stock for ${variant.sku}`,
    );
    expect((await ctx.repos.stock.balances([variant.id])).get(variant.id)).toBe(0);
  });
});

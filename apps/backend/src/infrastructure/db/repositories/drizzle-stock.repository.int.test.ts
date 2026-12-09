import { afterAll, describe, expect, it } from "bun:test";
import { createIntegrationContext } from "../../../../tests/helpers/int-context";
import { createProductFixture } from "../../../../tests/helpers/int-fixtures";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());

const movement = (
  variantId: string,
  quantity: number,
  reason: "initial" | "adjustment" = "adjustment",
) => ({
  id: Bun.randomUUIDv7(),
  variantId,
  quantity,
  reason,
  referenceId: null,
  note: null,
});

describe("DrizzleStockRepository (DB)", () => {
  it("balances = jumlah ledger per varian, 0 untuk varian tanpa ledger", async () => {
    const { variants } = await createProductFixture(ctx, {
      variants: [{ price: 1000 }, { price: 2000 }],
    });
    const [a, b] = variants;
    if (!a || !b) throw new Error("fixture");
    await ctx.repos.stock.append([movement(a.id, 5, "initial"), movement(a.id, -2)], ctx.actor);
    const balances = await ctx.repos.stock.balances([a.id, b.id, crypto.randomUUID()]);
    expect(balances.get(a.id)).toBe(3);
    expect(balances.get(b.id)).toBe(0);
    expect([...balances.values()]).toEqual([3, 0, 0]);
    expect((await ctx.repos.stock.balances([])).size).toBe(0);
  });

  it("listByVariant mengurutkan kronologis dan balanceAfter kumulatif, juga di halaman berikutnya", async () => {
    const { variants } = await createProductFixture(ctx);
    const [variant] = variants;
    if (!variant) throw new Error("fixture");
    // append terpisah dengan jeda supaya created_at berbeda.
    for (const [quantity, reason] of [
      [5, "initial"],
      [-2, "adjustment"],
      [10, "adjustment"],
    ] as const) {
      await ctx.repos.stock.append([movement(variant.id, quantity, reason)], ctx.actor);
      await Bun.sleep(5);
    }
    const all = await ctx.repos.stock.listByVariant(variant.id, { page: 1, limit: 10 });
    expect(all.items.map((m) => [m.quantity, m.balanceAfter])).toEqual([
      [5, 5],
      [-2, 3],
      [10, 13],
    ]);
    expect(all.total).toBe(3);
    expect(all.items[0]).toMatchObject({
      reason: "initial",
      createdBy: "system",
      note: null,
      referenceId: null,
    });

    const page2 = await ctx.repos.stock.listByVariant(variant.id, { page: 2, limit: 2 });
    expect(page2.items.map((m) => m.balanceAfter)).toEqual([13]);
    expect(page2.total).toBe(3);
  });

  it("baris dalam satu append tetap berurutan stabil (tie-break id)", async () => {
    const { variants } = await createProductFixture(ctx);
    const [variant] = variants;
    if (!variant) throw new Error("fixture");
    await ctx.repos.stock.append(
      [movement(variant.id, 4, "initial"), movement(variant.id, 6)],
      ctx.actor,
    );
    const { items } = await ctx.repos.stock.listByVariant(variant.id, { page: 1, limit: 10 });
    expect(items.map((m) => m.balanceAfter)).toEqual([4, 10]);
  });

  it("lockForUpdate mengembalikan varian aktif urut id dan mengabaikan yang terhapus", async () => {
    const { variants } = await createProductFixture(ctx, {
      variants: [{ price: 1 }, { price: 2 }, { price: 3 }],
    });
    const ids = variants.map((v) => v.id);
    const lastId = ids[2];
    if (!lastId) throw new Error("fixture");
    const first = await ctx.uow.run((repos) => repos.variants.lockForUpdate([...ids].reverse()));
    expect(first.map((v) => v.id)).toEqual([...ids].sort());
    await ctx.repos.variants.softDelete(lastId, ctx.actor);
    const second = await ctx.uow.run((repos) => repos.variants.lockForUpdate(ids));
    expect(second.map((v) => v.id)).toEqual(ids.slice(0, 2).sort());
  });

  it("dua penyesuaian paralel pada varian yang sama berjalan berurutan (tidak ada stok negatif)", async () => {
    const { variants } = await createProductFixture(ctx);
    const [variant] = variants;
    if (!variant) throw new Error("fixture");
    await ctx.repos.stock.append([movement(variant.id, 3, "initial")], ctx.actor);
    // Setiap transaksi mengunci varian, membaca saldo, lalu menulis hanya kalau cukup.
    const adjust = () =>
      ctx.uow.run(async (repos) => {
        await repos.variants.lockForUpdate([variant.id]);
        const current = (await repos.stock.balances([variant.id])).get(variant.id) ?? 0;
        if (current - 1 < 0) return false;
        await repos.stock.append([movement(variant.id, -1)], ctx.actor);
        return true;
      });
    const results = await Promise.all(Array.from({ length: 6 }, adjust));
    expect(results.filter(Boolean)).toHaveLength(3);
    expect((await ctx.repos.stock.balances([variant.id])).get(variant.id)).toBe(0);
  });
});

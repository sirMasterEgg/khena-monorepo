import { afterAll, describe, expect, it } from "bun:test";
import { createIntegrationContext, unique } from "../../../../tests/helpers/int-context";
import { createProductFixture } from "../../../../tests/helpers/int-fixtures";
import { DrizzlePublicCatalogQuery } from "../queries/drizzle-public-catalog.query";
import { auth_users } from "../schema";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());
const repo = ctx.repos.wishlists;
const catalog = new DrizzlePublicCatalogQuery(ctx.db);

async function createUser() {
  const tag = unique();
  const id = `wl-${tag}`;
  await ctx.db.insert(auth_users).values({
    id,
    name: "Wishlist User",
    email: `${tag}@int.test`,
    phone: `08${tag.replace(/\D/g, "1").padEnd(10, "1").slice(0, 10)}`,
  });
  return { id, actor: { kind: "user" as const, id } };
}

describe("wishlist (DB)", () => {
  it("addIfAbsent idempoten: kedua kalinya false dan tidak ada baris ganda", async () => {
    const user = await createUser();
    const { product } = await createProductFixture(ctx);
    const first = await repo.addIfAbsent(
      { id: Bun.randomUUIDv7(), userId: user.id, productId: product.id },
      user.actor,
    );
    const second = await repo.addIfAbsent(
      { id: Bun.randomUUIDv7(), userId: user.id, productId: product.id },
      user.actor,
    );
    expect([first, second]).toEqual([true, false]);
    const list = await repo.listByUser(user.id, { page: 1, limit: 10 });
    expect(list.total).toBe(1);
    expect(list.items[0]?.productId).toBe(product.id);
  });

  it("dua penyimpanan paralel hanya menghasilkan satu baris", async () => {
    const user = await createUser();
    const { product } = await createProductFixture(ctx);
    const results = await Promise.all(
      [1, 2, 3].map(() =>
        repo.addIfAbsent(
          { id: Bun.randomUUIDv7(), userId: user.id, productId: product.id },
          user.actor,
        ),
      ),
    );
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("soft delete mengisi audit, mengeluarkan dari daftar, dan produk boleh disimpan lagi", async () => {
    const user = await createUser();
    const { product } = await createProductFixture(ctx);
    await repo.addIfAbsent(
      { id: Bun.randomUUIDv7(), userId: user.id, productId: product.id },
      user.actor,
    );
    expect(await repo.softDelete(user.id, product.id, user.actor)).toBe(true);
    expect(await repo.softDelete(user.id, product.id, user.actor)).toBe(false);
    expect((await repo.listByUser(user.id, { page: 1, limit: 10 })).total).toBe(0);
    const again = await repo.addIfAbsent(
      { id: Bun.randomUUIDv7(), userId: user.id, productId: product.id },
      user.actor,
    );
    expect(again).toBe(true);
  });

  it("daftar terbaru dulu, dipaginasi, dan terpisah per user", async () => {
    const user = await createUser();
    const other = await createUser();
    const a = await createProductFixture(ctx);
    const b = await createProductFixture(ctx);
    await repo.addIfAbsent(
      { id: Bun.randomUUIDv7(), userId: user.id, productId: a.product.id },
      user.actor,
    );
    await Bun.sleep(5);
    await repo.addIfAbsent(
      { id: Bun.randomUUIDv7(), userId: user.id, productId: b.product.id },
      user.actor,
    );
    await repo.addIfAbsent(
      { id: Bun.randomUUIDv7(), userId: other.id, productId: a.product.id },
      other.actor,
    );
    const page1 = await repo.listByUser(user.id, { page: 1, limit: 1 });
    expect(page1.total).toBe(2);
    expect(page1.items.map((i) => i.productId)).toEqual([b.product.id]);
    const page2 = await repo.listByUser(user.id, { page: 2, limit: 1 });
    expect(page2.items.map((i) => i.productId)).toEqual([a.product.id]);
  });

  it("listProductsByIds hanya mengembalikan produk layak tayang", async () => {
    const live = await createProductFixture(ctx, { variants: [{ price: 500_000 }] });
    const draft = await createProductFixture(ctx, {
      status: "draft",
      variants: [{ price: 500_000 }],
    });
    const rows = await catalog.listProductsByIds([live.product.id, draft.product.id]);
    expect(rows.map((r) => r.id)).toEqual([live.product.id]);
    expect(await catalog.listProductsByIds([])).toEqual([]);
  });
});

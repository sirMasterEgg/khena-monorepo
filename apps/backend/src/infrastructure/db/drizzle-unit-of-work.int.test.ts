import { afterAll, describe, expect, it } from "bun:test";
import { createIntegrationContext, unique } from "../../../tests/helpers/int-context";
import { createRoomTypeFixture } from "../../../tests/helpers/int-fixtures";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());

describe("DrizzleUnitOfWork (DB)", () => {
  async function category() {
    const tag = unique();
    const roomType = await createRoomTypeFixture(ctx);
    return ctx.repos.categories.create(
      {
        id: Bun.randomUUIDv7(),
        roomTypeId: roomType.id,
        name: `UoW ${tag}`,
        slug: `uow-${tag}`,
        status: "published",
        sortOrder: 0,
      },
      ctx.actor,
    );
  }

  function productData(categoryId: string, tag: string) {
    return {
      id: Bun.randomUUIDv7(),
      categoryId,
      name: `Produk ${tag}`,
      slug: `produk-${tag}`,
      baseSku: `U${tag.toUpperCase()}`,
      description: "x",
      materials: null,
      status: "draft" as const,
      weightGrams: 1000,
      lengthCm: null,
      widthCm: null,
      heightCm: null,
      minStockAlert: 0,
    };
  }

  it("error di dalam run() me-rollback insert produk, varian, dan ledger", async () => {
    const cat = await category();
    const tag = unique();
    const data = productData(cat.id, tag);
    const variantId = Bun.randomUUIDv7();
    const error = await ctx.uow
      .run(async (repos) => {
        await repos.products.create(data, ctx.actor);
        await repos.variants.createMany(
          [
            {
              id: variantId,
              productId: data.id,
              sku: `${data.baseSku}-A`,
              colorId: null,
              price: 1000,
              compareAtPrice: null,
              visibility: "visible",
              sortOrder: 0,
            },
          ],
          ctx.actor,
        );
        await repos.stock.append(
          [
            {
              id: Bun.randomUUIDv7(),
              variantId,
              quantity: 5,
              reason: "initial",
              referenceId: null,
              note: null,
            },
          ],
          ctx.actor,
        );
        throw new Error("boom");
      })
      .catch((e: unknown) => e);
    expect((error as Error).message).toBe("boom");
    expect(await ctx.repos.products.findById(data.id)).toBeNull();
    expect(await ctx.repos.variants.findById(variantId)).toBeNull();
    expect((await ctx.repos.stock.balances([variantId])).get(variantId)).toBe(0);
  });

  it("tanpa error, semua perubahan di-commit", async () => {
    const cat = await category();
    const data = productData(cat.id, unique());
    await ctx.uow.run(async (repos) => {
      await repos.products.create(data, ctx.actor);
    });
    expect((await ctx.repos.products.findById(data.id))?.id).toBe(data.id);
  });

  it("pelanggaran unique di tengah transaksi (SKU varian ganda) me-rollback produk-nya juga", async () => {
    const cat = await category();
    const first = productData(cat.id, unique());
    const second = productData(cat.id, unique());
    const sku = `${first.baseSku}-DUP`;
    const variant = (productId: string) => ({
      id: Bun.randomUUIDv7(),
      productId,
      sku,
      colorId: null,
      price: 1000,
      compareAtPrice: null,
      visibility: "visible" as const,
      sortOrder: 0,
    });
    await ctx.uow.run(async (repos) => {
      await repos.products.create(first, ctx.actor);
      await repos.variants.createMany([variant(first.id)], ctx.actor);
    });
    const error = await ctx.uow
      .run(async (repos) => {
        await repos.products.create(second, ctx.actor);
        await repos.variants.createMany([variant(second.id)], ctx.actor);
      })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(await ctx.repos.products.findById(second.id)).toBeNull();
    expect(await ctx.repos.products.findById(first.id)).not.toBeNull();
  });
});

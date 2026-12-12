import { afterAll, describe, expect, it } from "bun:test";
import { createIntegrationContext, unique } from "../../../../tests/helpers/int-context";
import {
  createProductFixture,
  createRoomTypeFixture,
} from "../../../../tests/helpers/int-fixtures";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());

describe("room type, finish, warna (DB)", () => {
  it("categoryCount room type dan statistik kategori mengikuti data aktif", async () => {
    const before = await ctx.repos.categories.stats();
    const fixture = await createProductFixture(ctx);
    const room = await ctx.repos.roomTypes.findById(
      (await ctx.repos.categories.findById(fixture.category.id))?.roomType.id ?? "",
    );
    expect(room?.categoryCount).toBe(1);
    const after = await ctx.repos.categories.stats();
    expect(after.totalCategories).toBe(before.totalCategories + 1);
    expect(after.roomGroups).toBeGreaterThanOrEqual(before.roomGroups);
  });

  it("slug room type yang di-soft delete boleh dipakai lagi", async () => {
    const room = await createRoomTypeFixture(ctx);
    await ctx.repos.roomTypes.softDelete(room.id, ctx.actor);
    const again = await ctx.repos.roomTypes.create(
      { id: Bun.randomUUIDv7(), name: room.name, slug: room.slug, sortOrder: 0 },
      ctx.actor,
    );
    expect(again.id).not.toBe(room.id);
  });

  it("warna menyimpan finish + notes dan finish terhitung dipakai", async () => {
    const finish = await ctx.repos.finishes.create(
      { id: Bun.randomUUIDv7(), name: `Finish ${unique()}` },
      ctx.actor,
    );
    const color = await ctx.repos.colors.create(
      {
        id: Bun.randomUUIDv7(),
        name: `Warna ${unique()}`,
        hexCode: "#ABCDEF",
        finishId: finish.id,
        notes: "catatan",
      },
      ctx.actor,
    );
    expect(color.finish).toEqual({ id: finish.id, name: finish.name });
    expect(color.notes).toBe("catatan");
    expect(await ctx.repos.finishes.countActiveColors(finish.id)).toBe(1);
    await ctx.repos.colors.softDelete(color.id, ctx.actor);
    expect(await ctx.repos.finishes.countActiveColors(finish.id)).toBe(0);
  });

  it("care instruction: cari tanpa beda huruf, unik, dan hitung pemakaian produk aktif", async () => {
    const text = `Lap kain ${unique()}`;
    const care = await ctx.repos.careInstructions.create(
      { id: Bun.randomUUIDv7(), instruction: text, sortOrder: 1 },
      ctx.actor,
    );
    expect((await ctx.repos.careInstructions.findByText(text.toUpperCase()))?.id).toBe(care.id);
    // Index unik parsial atas lower(instruction); pola `.catch` seperti integration test lain.
    const rejected = await ctx.repos.careInstructions
      .create({ id: Bun.randomUUIDv7(), instruction: text.toUpperCase(), sortOrder: 2 }, ctx.actor)
      .catch((e: unknown) => e);
    expect(rejected).toBeInstanceOf(Error);
    const updated = await ctx.repos.careInstructions.update(care.id, { sortOrder: 4 }, ctx.actor);
    expect(updated).toMatchObject({ instruction: text, sortOrder: 4 });

    const { product } = await createProductFixture(ctx);
    await ctx.repos.products.replaceCareInstructions(
      product.id,
      [care.id],
      () => Bun.randomUUIDv7(),
      ctx.actor,
    );
    expect(await ctx.repos.careInstructions.countProductsUsing(care.id)).toBe(1);
    await ctx.repos.products.softDelete(product.id, ctx.actor);
    expect(await ctx.repos.careInstructions.countProductsUsing(care.id)).toBe(0);

    await ctx.repos.careInstructions.softDelete(care.id, ctx.actor);
    expect(await ctx.repos.careInstructions.findById(care.id)).toBeNull();
    const again = await ctx.repos.careInstructions.create(
      { id: Bun.randomUUIDv7(), instruction: text, sortOrder: 1 },
      ctx.actor,
    );
    await ctx.repos.careInstructions.softDelete(again.id, ctx.actor);
  });
});

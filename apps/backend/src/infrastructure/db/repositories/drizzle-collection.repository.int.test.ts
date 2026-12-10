import { afterAll, describe, expect, it } from "bun:test";
import { createIntegrationContext, unique } from "../../../../tests/helpers/int-context";
import { createProductFixture } from "../../../../tests/helpers/int-fixtures";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());

const newCollection = (slug: string) => ({
  id: Bun.randomUUIDv7(),
  name: `Koleksi ${slug}`,
  slug,
  description: null,
  coverMediaId: null,
  bannerMediaId: null,
  status: "published" as const,
});

describe("DrizzleCollectionRepository (DB)", () => {
  it("replaceItems: tambah, urut ulang, hapus; varian soft delete tidak tampil", async () => {
    const one = await createProductFixture(ctx);
    const two = await createProductFixture(ctx);
    const [v1] = one.variants;
    const [v2] = two.variants;
    if (!v1 || !v2) throw new Error("fixture tanpa varian");
    const collection = await ctx.repos.collections.create(
      newCollection(`c-${unique()}`),
      ctx.actor,
    );

    await ctx.repos.collections.replaceItems(
      collection.id,
      [v1.id, v2.id],
      () => Bun.randomUUIDv7(),
      ctx.actor,
    );
    expect((await ctx.repos.collections.listItems(collection.id)).map((i) => i.variantId)).toEqual([
      v1.id,
      v2.id,
    ]);

    await ctx.repos.collections.replaceItems(
      collection.id,
      [v2.id, v1.id],
      () => Bun.randomUUIDv7(),
      ctx.actor,
    );
    const reordered = await ctx.repos.collections.listItems(collection.id);
    expect(reordered.map((i) => [i.variantId, i.sortOrder])).toEqual([
      [v2.id, 0],
      [v1.id, 1],
    ]);

    // item yang pernah dihapus boleh masuk lagi (partial unique)
    await ctx.repos.collections.replaceItems(
      collection.id,
      [v2.id],
      () => Bun.randomUUIDv7(),
      ctx.actor,
    );
    await ctx.repos.collections.replaceItems(
      collection.id,
      [v2.id, v1.id],
      () => Bun.randomUUIDv7(),
      ctx.actor,
    );
    expect(await ctx.repos.collections.listItems(collection.id)).toHaveLength(2);

    await ctx.repos.variants.softDelete(v1.id, ctx.actor);
    expect((await ctx.repos.collections.listItems(collection.id)).map((i) => i.variantId)).toEqual([
      v2.id,
    ]);
    expect(await ctx.repos.collections.findActiveVariantIds([v1.id, v2.id])).toEqual([v2.id]);
    const listed = await ctx.repos.collections.list({
      page: 1,
      limit: 100,
      search: collection.slug,
    });
    expect(listed.items[0]?.totalProducts).toBe(1);
  });

  it("slug yang di-soft delete boleh dipakai lagi dan stats menghitung status", async () => {
    const slug = `c-${unique()}`;
    const first = await ctx.repos.collections.create(newCollection(slug), ctx.actor);
    await ctx.repos.collections.softDelete(first.id, ctx.actor);
    const second = await ctx.repos.collections.create(newCollection(slug), ctx.actor);
    expect(second.id).not.toBe(first.id);
    const stats = await ctx.repos.collections.stats();
    expect(stats.totalCollections).toBeGreaterThanOrEqual(1);
    expect(stats.published).toBeGreaterThanOrEqual(1);
  });
});

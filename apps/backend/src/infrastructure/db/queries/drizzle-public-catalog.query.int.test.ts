import { afterAll, describe, expect, it } from "bun:test";
import { createIntegrationContext } from "../../../../tests/helpers/int-context";
import { createProductFixture } from "../../../../tests/helpers/int-fixtures";
import { DrizzlePublicCatalogQuery } from "./drizzle-public-catalog.query";

const ctx = createIntegrationContext();
const query = new DrizzlePublicCatalogQuery(ctx.db);
afterAll(() => ctx.pool.end());

const list = (
  categorySlug: string,
  sort: "newest" | "price_asc" | "price_desc" | "name" = "newest",
) => query.listProducts({ categorySlug, sort, page: 1, limit: 12 });

describe("DrizzlePublicCatalogQuery (DB)", () => {
  it("hanya produk published dengan kategori published dan ≥ 1 varian visible", async () => {
    const ok = await createProductFixture(ctx, {
      variants: [{ price: 2_000_000, compareAtPrice: 2_500_000 }],
    });
    expect((await list(ok.category.slug)).items.map((i) => i.id)).toEqual([ok.product.id]);

    const draft = await createProductFixture(ctx, { status: "draft" });
    expect((await list(draft.category.slug)).total).toBe(0);

    const hiddenOnly = await createProductFixture(ctx, {
      variants: [{ price: 1000, visibility: "hidden" }],
    });
    expect((await list(hiddenOnly.category.slug)).total).toBe(0);

    const draftCategory = await createProductFixture(ctx, { categoryStatus: "draft" });
    expect((await list(draftCategory.category.slug)).total).toBe(0);
    expect(await query.getProduct({ by: "slug", value: draftCategory.product.slug })).toBeNull();

    const deleted = await createProductFixture(ctx);
    await ctx.repos.products.softDelete(deleted.product.id, ctx.actor);
    expect((await list(deleted.category.slug)).total).toBe(0);
    expect(await query.getProduct({ by: "slug", value: deleted.product.slug })).toBeNull();
  });

  it("price/compareAtPrice dari varian visible termurah (number), varian hidden diabaikan", async () => {
    const f = await createProductFixture(ctx, {
      variants: [
        { price: 3_000_000, compareAtPrice: 3_500_000 },
        { price: 2_000_000, compareAtPrice: 2_600_000 },
        { price: 100, visibility: "hidden" },
      ],
    });
    const [row] = (await list(f.category.slug)).items;
    expect(row).toMatchObject({ price: 2_000_000, compareAtPrice: 2_600_000, inStock: false });
    expect(typeof row?.price).toBe("number");
  });

  it("inStock true hanya kalau ada varian visible bersaldo > 0 (varian hidden bersaldo tidak dihitung)", async () => {
    const f = await createProductFixture(ctx, {
      variants: [{ price: 1000 }, { price: 2000, visibility: "hidden" }],
    });
    const [visible, hidden] = f.variants;
    if (!visible || !hidden) throw new Error("fixture");
    const append = (variantId: string, quantity: number) =>
      ctx.repos.stock.append(
        [
          {
            id: Bun.randomUUIDv7(),
            variantId,
            quantity,
            reason: "initial",
            referenceId: null,
            note: null,
          },
        ],
        ctx.actor,
      );
    await append(hidden.id, 9);
    expect((await list(f.category.slug)).items[0]?.inStock).toBe(false);
    await append(visible.id, 1);
    expect((await list(f.category.slug)).items[0]?.inStock).toBe(true);
  });

  it("filter nama (escape wildcard), urutan harga, dan pagination dengan total", async () => {
    const cheap = await createProductFixture(ctx, { variants: [{ price: 100 }] });
    const pricey = await createProductFixture(ctx, { variants: [{ price: 900 }] });
    for (const sort of ["price_asc", "price_desc"] as const) {
      const prices = (
        await query.listProducts({ sort, page: 1, limit: 10_000, search: "Produk" })
      ).items
        .filter((i) => [cheap.product.id, pricey.product.id].includes(i.id))
        .map((i) => i.price);
      expect(prices).toEqual(sort === "price_asc" ? [100, 900] : [900, 100]);
    }
    expect(
      (await query.listProducts({ sort: "newest", page: 1, limit: 12, search: "%" })).total,
    ).toBe(0);
    expect(
      (
        await query.listProducts({ sort: "newest", page: 1, limit: 12, search: cheap.tag })
      ).items.map((i) => i.id),
    ).toEqual([cheap.product.id]);
    const page = await query.listProducts({ sort: "name", page: 1, limit: 1 });
    expect(page.items).toHaveLength(1);
    expect(page.total).toBeGreaterThan(1);
  });

  it("detail: varian visible berurutan dengan stok number, gambar terpisah per varian, kolom bigint jadi number", async () => {
    const f = await createProductFixture(ctx, {
      variants: [
        { price: 5_000_000, compareAtPrice: 6_000_000, sortOrder: 2 },
        { price: 4_000_000, sortOrder: 1 },
        { price: 1, visibility: "hidden" },
      ],
    });
    const [a, b] = f.variants;
    if (!a || !b) throw new Error("fixture");
    await ctx.repos.stock.append(
      [
        {
          id: Bun.randomUUIDv7(),
          variantId: a.id,
          quantity: 4,
          reason: "initial",
          referenceId: null,
          note: null,
        },
      ],
      ctx.actor,
    );
    await ctx.repos.productImages.createMany(
      [
        {
          id: Bun.randomUUIDv7(),
          productId: f.product.id,
          variantId: null,
          objectKey: `k/${f.tag}-umum.png`,
          mimeType: "image/png",
          sizeBytes: 1,
          altText: "Umum",
          sortOrder: 0,
        },
        {
          id: Bun.randomUUIDv7(),
          productId: f.product.id,
          variantId: a.id,
          objectKey: `k/${f.tag}-a.png`,
          mimeType: "image/png",
          sizeBytes: 1,
          altText: null,
          sortOrder: 1,
        },
      ],
      ctx.actor,
    );
    const detail = await query.getProduct({ by: "slug", value: f.product.slug });
    expect(detail?.variants.map((v) => [v.id, v.price, v.stock])).toEqual([
      [b.id, 4_000_000, 0],
      [a.id, 5_000_000, 4],
    ]);
    expect(typeof detail?.variants[1]?.price).toBe("number");
    expect(detail?.variants[1]?.compareAtPrice).toBe(6_000_000);
    expect(detail?.images.map((i) => [i.objectKey, i.variantId])).toEqual([
      [`k/${f.tag}-umum.png`, null],
      [`k/${f.tag}-a.png`, a.id],
    ]);
    expect(detail?.category.slug).toBe(f.category.slug);
  });

  it("countProductsByCategory sama dengan total daftar produk per kategori", async () => {
    const f = await createProductFixture(ctx);
    const counts = await query.countProductsByCategory();
    const mine = counts.find((row) => row.slug === f.category.slug);
    expect(mine?.count).toBe((await list(f.category.slug)).total);
    expect(mine?.count).toBeGreaterThan(0);

    await ctx.repos.roomTypes.softDelete(f.category.roomTypeId, ctx.actor);
    expect((await query.countProductsByCategory()).some((r) => r.slug === f.category.slug)).toBe(
      false,
    );
  });

  it("room type terhapus menyembunyikan produk; pencarian by base SKU, slug, dan id", async () => {
    const f = await createProductFixture(ctx);
    expect((await query.getProduct({ by: "baseSku", value: f.product.baseSku }))?.id).toBe(
      f.product.id,
    );
    expect((await query.getProduct({ by: "slug", value: f.product.slug }))?.baseSku).toBe(
      f.product.baseSku,
    );
    expect((await query.getProduct({ by: "id", value: f.product.id }))?.slug).toBe(f.product.slug);
    expect(
      (await query.listRoomTypes({ roomSlug: undefined, page: 1, limit: 100 })).total,
    ).toBeGreaterThan(0);

    await ctx.repos.roomTypes.softDelete(f.category.roomTypeId, ctx.actor);
    expect(await query.getProduct({ by: "id", value: f.product.id })).toBeNull();
    expect((await list(f.category.slug)).total).toBe(0);
  });

  it("filter room, collection, color, harga, dan sort name_desc", async () => {
    const a = await createProductFixture(ctx, { variants: [{ price: 1_000_000 }] });
    const b = await createProductFixture(ctx, { variants: [{ price: 3_000_000 }] });
    const va = a.variants[0];
    if (!va) throw new Error("fixture");
    const collection = await ctx.repos.collections.create(
      {
        id: Bun.randomUUIDv7(),
        name: `Koleksi ${a.tag}`,
        slug: `koleksi-${a.tag}`,
        description: null,
        coverMediaId: null,
        bannerMediaId: null,
        status: "published",
      },
      ctx.actor,
    );
    await ctx.repos.collections.replaceItems(
      collection.id,
      [va.id],
      () => Bun.randomUUIDv7(),
      ctx.actor,
    );
    const room = await ctx.repos.roomTypes.findById(a.category.roomTypeId);
    const base = { sort: "name" as const, page: 1, limit: 12 };
    expect(
      (await query.listProducts({ ...base, roomSlug: room?.slug })).items.map((i) => i.id),
    ).toEqual([a.product.id]);
    expect(
      (await query.listProducts({ ...base, collectionSlug: collection.slug })).items.map(
        (i) => i.id,
      ),
    ).toEqual([a.product.id]);
    expect(
      (
        await query.listProducts({
          ...base,
          roomSlug: room?.slug,
          minPrice: 2_000_000,
        })
      ).total,
    ).toBe(0);
    expect(
      (await query.listProducts({ ...base, categorySlug: b.category.slug, maxPrice: 3_000_000 }))
        .total,
    ).toBe(1);
    expect(
      (
        await query.listProducts({
          ...base,
          categorySlug: b.category.slug,
          colorId: Bun.randomUUIDv7(),
        })
      ).total,
    ).toBe(0);

    // Collection draft tidak ikut sebagai filter maupun daftar publik.
    await ctx.repos.collections.update(collection.id, { status: "draft" }, ctx.actor);
    expect((await query.listProducts({ ...base, collectionSlug: collection.slug })).total).toBe(0);
    const listed = await query.listCollections({ page: 1, limit: 100 });
    expect(listed.items.some((c) => c.id === collection.id)).toBe(false);
  });

  it("related: collection yang sama dulu, lalu kategori yang sama, tanpa produk itu sendiri", async () => {
    const origin = await createProductFixture(ctx);
    const sameCategory = await ctx.repos.products.create(
      {
        id: Bun.randomUUIDv7(),
        categoryId: origin.category.id,
        name: "Saudara Kategori",
        slug: `saudara-${origin.tag}`,
        baseSku: `S${origin.tag.toUpperCase()}`,
        description: "x",
        materials: null,
        status: "published",
        weightGrams: 1,
        depthCm: null,
        widthCm: null,
        heightCm: null,
        minStockAlert: 0,
      },
      ctx.actor,
    );
    await ctx.repos.variants.createMany(
      [
        {
          id: Bun.randomUUIDv7(),
          productId: sameCategory.id,
          sku: `S${origin.tag.toUpperCase()}-V0`,
          colorId: null,
          price: 10,
          compareAtPrice: null,
          visibility: "visible" as const,
          sortOrder: 0,
        },
      ],
      ctx.actor,
    );
    const inCollection = await createProductFixture(ctx);
    const [vo] = origin.variants;
    const [vc] = inCollection.variants;
    if (!vo || !vc) throw new Error("fixture");
    const collection = await ctx.repos.collections.create(
      {
        id: Bun.randomUUIDv7(),
        name: `Rel ${origin.tag}`,
        slug: `rel-${origin.tag}`,
        description: null,
        coverMediaId: null,
        bannerMediaId: null,
        status: "published",
      },
      ctx.actor,
    );
    await ctx.repos.collections.replaceItems(
      collection.id,
      [vo.id, vc.id],
      () => Bun.randomUUIDv7(),
      ctx.actor,
    );
    const related = await query.listRelatedProducts(origin.product.id, 8);
    expect(related.map((r) => r.id)).toEqual([inCollection.product.id, sameCategory.id]);
    expect((await query.listRelatedProducts(origin.product.id, 1)).map((r) => r.id)).toEqual([
      inCollection.product.id,
    ]);

    const stats = (await query.listCollections({ page: 1, limit: 100 })).items.find(
      (c) => c.id === collection.id,
    );
    expect(stats).toMatchObject({ totalProducts: 2, hasSoldOutProduct: true });
  });
});

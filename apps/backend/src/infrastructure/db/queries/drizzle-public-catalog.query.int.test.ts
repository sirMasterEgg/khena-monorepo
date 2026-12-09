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
    expect(await query.getProductBySlug(draftCategory.product.slug)).toBeNull();

    const deleted = await createProductFixture(ctx);
    await ctx.repos.products.softDelete(deleted.product.id, ctx.actor);
    expect((await list(deleted.category.slug)).total).toBe(0);
    expect(await query.getProductBySlug(deleted.product.slug)).toBeNull();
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
        await query.listProducts({ sort, page: 1, limit: 48, search: "Produk" })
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
    const detail = await query.getProductBySlug(f.product.slug);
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
});

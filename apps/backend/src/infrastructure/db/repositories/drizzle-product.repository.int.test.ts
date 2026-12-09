import { afterAll, describe, expect, it } from "bun:test";
import { createIntegrationContext } from "../../../../tests/helpers/int-context";
import { createProductFixture } from "../../../../tests/helpers/int-fixtures";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());

describe("DrizzleProductRepository.list (DB)", () => {
  it("agregat varian dikembalikan sebagai number (bigint dari driver pg dipetakan)", async () => {
    const { product, variants, tag } = await createProductFixture(ctx, {
      variants: [
        { price: 4_500_000 },
        { price: 750_000 },
        { price: 9_999_000, visibility: "hidden" },
      ],
    });
    const [first] = variants;
    if (!first) throw new Error("fixture");
    await ctx.repos.stock.append(
      [
        {
          id: Bun.randomUUIDv7(),
          variantId: first.id,
          quantity: 7,
          reason: "initial",
          referenceId: null,
          note: null,
        },
      ],
      ctx.actor,
    );
    const { items } = await ctx.repos.products.list({ page: 1, limit: 5, search: tag });
    const row = items.find((i) => i.id === product.id);
    expect(row).toMatchObject({
      variantCount: 3,
      totalStock: 7,
      minPrice: 750_000,
      maxPrice: 9_999_000,
      thumbnailKey: null,
    });
    expect(typeof row?.minPrice).toBe("number");
    expect(typeof row?.maxPrice).toBe("number");
  });

  it("produk tanpa varian: min/max null dan stok 0; varian terhapus tidak dihitung", async () => {
    const { product, variants, tag } = await createProductFixture(ctx, {
      variants: [{ price: 1000 }],
    });
    const [only] = variants;
    if (!only) throw new Error("fixture");
    await ctx.repos.variants.softDelete(only.id, ctx.actor);
    const row = (await ctx.repos.products.list({ page: 1, limit: 5, search: tag })).items.find(
      (i) => i.id === product.id,
    );
    expect(row).toMatchObject({ variantCount: 0, totalStock: 0, minPrice: null, maxPrice: null });
  });

  it("thumbnailKey = gambar aktif pertama; filter kategori/status dan pencarian base SKU bekerja", async () => {
    const { product, category, tag } = await createProductFixture(ctx, { status: "draft" });
    await ctx.repos.productImages.createMany(
      [
        {
          id: Bun.randomUUIDv7(),
          productId: product.id,
          variantId: null,
          objectKey: `k/${tag}-b.png`,
          mimeType: "image/png",
          sizeBytes: 1,
          altText: null,
          sortOrder: 2,
        },
        {
          id: Bun.randomUUIDv7(),
          productId: product.id,
          variantId: null,
          objectKey: `k/${tag}-a.png`,
          mimeType: "image/png",
          sizeBytes: 1,
          altText: null,
          sortOrder: 1,
        },
      ],
      ctx.actor,
    );
    const byCategory = await ctx.repos.products.list({
      page: 1,
      limit: 5,
      categoryId: category.id,
      status: "draft",
    });
    expect(byCategory.total).toBe(1);
    expect(byCategory.items[0]?.thumbnailKey).toBe(`k/${tag}-a.png`);
    expect(
      (
        await ctx.repos.products.list({
          page: 1,
          limit: 5,
          categoryId: category.id,
          status: "published",
        })
      ).total,
    ).toBe(0);
    expect(
      (await ctx.repos.products.list({ page: 1, limit: 5, search: product.baseSku.toLowerCase() }))
        .total,
    ).toBe(1);
  });
});

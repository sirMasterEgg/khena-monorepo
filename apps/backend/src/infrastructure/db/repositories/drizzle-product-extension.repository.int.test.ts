import { afterAll, describe, expect, it } from "bun:test";
import { createIntegrationContext, unique } from "../../../../tests/helpers/int-context";
import { createProductFixture } from "../../../../tests/helpers/int-fixtures";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());

async function newMedia(tag: string) {
  const [file] = await Promise.all([
    ctx.repos.media.create(
      {
        id: Bun.randomUUIDv7(),
        folderId: null,
        name: `m-${tag}.png`,
        originalName: null,
        type: "image",
        mimeType: "image/png",
        extension: "png",
        sizeBytes: 10,
        objectKey: `int/${tag}.png`,
        width: 1,
        height: 1,
        altText: null,
        status: "ready",
        uploadId: null,
      },
      ctx.actor,
    ),
  ]);
  return file;
}

describe("produk: kolom perluasan (DB)", () => {
  it("menyimpan dimensi dus, harga modal/diskon/marketplace, dan berat kirim memakai berat dus bila ada", async () => {
    const { product, variants } = await createProductFixture(ctx);
    const [variant] = variants;
    if (!variant) throw new Error("fixture tanpa varian");
    await ctx.repos.variants.update(
      variant.id,
      {
        discountPercent: 10,
        capitalPrice: 60_000,
        marketplacePrice: 120_000,
        compareAtPrice: 111_111,
      },
      ctx.actor,
    );
    const stored = await ctx.repos.variants.findById(variant.id);
    expect(stored).toMatchObject({
      discountPercent: 10,
      capitalPrice: 60_000,
      marketplacePrice: 120_000,
    });

    const purchasable = async () =>
      (await ctx.repos.variants.findPurchasableBySkus([variant.sku]))[0]?.weightGrams;
    // Cabang 1: tanpa berat dus → berat produk.
    expect(await purchasable()).toBe(product.weightGrams);
    // Cabang 2: berat dus terisi → dipakai menggantikan berat produk.
    await ctx.repos.products.update(
      product.id,
      { boxWeightGrams: product.weightGrams + 500 },
      ctx.actor,
    );
    expect(await purchasable()).toBe(product.weightGrams + 500);
    const reloaded = await ctx.repos.products.findById(product.id);
    expect(reloaded).toMatchObject({ boxWeightGrams: product.weightGrams + 500, depthCm: null });
  });

  it("replaceMedia dan replaceCareInstructions: tambah, urut ulang, hapus, dan masuk lagi", async () => {
    const { product } = await createProductFixture(ctx);
    const a = await newMedia(`a-${unique()}`);
    const b = await newMedia(`b-${unique()}`);
    const next = () => Bun.randomUUIDv7();

    await ctx.repos.products.replaceMedia(product.id, [a?.id ?? "", b?.id ?? ""], next, ctx.actor);
    expect(await ctx.repos.products.listMediaIds(product.id)).toEqual([a?.id, b?.id]);
    await ctx.repos.products.replaceMedia(product.id, [b?.id ?? ""], next, ctx.actor);
    expect(await ctx.repos.products.listMediaIds(product.id)).toEqual([b?.id]);
    await ctx.repos.products.replaceMedia(product.id, [b?.id ?? "", a?.id ?? ""], next, ctx.actor);
    expect(await ctx.repos.products.listMediaIds(product.id)).toEqual([b?.id, a?.id]);

    const care = await ctx.repos.careInstructions.listAll();
    const first = care[0];
    if (first) {
      await ctx.repos.products.replaceCareInstructions(product.id, [first.id], next, ctx.actor);
      expect(await ctx.repos.products.listCareInstructionIds(product.id)).toEqual([first.id]);
      await ctx.repos.products.replaceCareInstructions(product.id, [], next, ctx.actor);
      expect(await ctx.repos.products.listCareInstructionIds(product.id)).toEqual([]);
    }
  });

  it("isInUse mendeteksi media yang dirujuk showcase, dimensi, dan gambar varian", async () => {
    const { product, variants } = await createProductFixture(ctx);
    const showcase = await newMedia(`s-${unique()}`);
    const dimension = await newMedia(`d-${unique()}`);
    const image = await newMedia(`i-${unique()}`);
    const free = await newMedia(`f-${unique()}`);
    if (!showcase || !dimension || !image || !free) throw new Error("media fixture gagal");
    expect(await ctx.repos.media.isInUse(free.id)).toBe(false);

    await ctx.repos.products.replaceMedia(
      product.id,
      [showcase.id],
      () => Bun.randomUUIDv7(),
      ctx.actor,
    );
    expect(await ctx.repos.media.isInUse(showcase.id)).toBe(true);

    await ctx.repos.products.update(product.id, { boxDimensionMediaId: dimension.id }, ctx.actor);
    expect(await ctx.repos.media.isInUse(dimension.id)).toBe(true);

    await ctx.repos.productImages.createMany(
      [
        {
          id: Bun.randomUUIDv7(),
          productId: product.id,
          variantId: variants[0]?.id ?? null,
          mediaId: image.id,
          objectKey: image.objectKey,
          mimeType: image.mimeType,
          sizeBytes: image.sizeBytes,
          altText: null,
          sortOrder: 0,
        },
      ],
      ctx.actor,
    );
    expect(await ctx.repos.media.isInUse(image.id)).toBe(true);
    await ctx.repos.productImages.softDeleteMediaImages(
      product.id,
      variants[0]?.id ?? null,
      ctx.actor,
    );
    expect(await ctx.repos.media.isInUse(image.id)).toBe(false);
  });

  it("stats dan list dengan sort bekerja di Postgres", async () => {
    await createProductFixture(ctx);
    const stats = await ctx.repos.products.stats();
    expect(stats.totalProducts).toBeGreaterThanOrEqual(1);
    expect(
      stats.totalPublished + stats.totalDraft + stats.totalScheduled + stats.totalArchived,
    ).toBe(stats.totalProducts);
    const page = await ctx.repos.products.list({ page: 1, limit: 5, sort: "name", order: "asc" });
    const names = page.items.map((i) => i.name);
    expect(names).toEqual([...names].sort((x, y) => x.localeCompare(y)));
  });
});

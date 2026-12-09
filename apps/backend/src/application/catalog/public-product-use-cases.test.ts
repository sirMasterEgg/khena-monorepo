import { describe, expect, it } from "bun:test";
import {
  type CatalogSetup,
  productInput,
  setupCatalog,
} from "../../../tests/helpers/catalog-setup";
import { adminCtx } from "../../../tests/helpers/contexts";
import { NotFoundError } from "../../domain/shared/errors";

const listQuery = { sort: "newest" as const, page: 1, limit: 12 };

async function seedCatalog(s: CatalogSetup) {
  const alpha = await s.createProduct.execute(productInput(s), adminCtx());
  const meja = s.repos.categories.seed({ name: "Meja", slug: "meja" });
  const beta = await s.createProduct.execute(
    productInput(s, {
      categoryId: meja.id,
      name: "Meja Beta",
      baseSku: "MEJA-001",
      variants: [{ sku: "MEJA-001-OAK", price: 2_250_000, visibility: "visible", initialStock: 3 }],
    }),
    adminCtx(),
  );
  const draft = await s.createProduct.execute(
    productInput(s, {
      name: "Lemari Delta",
      baseSku: "LEMARI-001",
      status: "draft",
      variants: [{ sku: "LEMARI-001-A", price: 5_000_000, visibility: "visible", initialStock: 2 }],
    }),
    adminCtx(),
  );
  return { alpha, beta, draft };
}

describe("ListPublicProductsUseCase", () => {
  it("hanya menampilkan produk published dengan varian visible, tanpa produk draft", async () => {
    const s = setupCatalog();
    await seedCatalog(s);
    const result = await s.listPublic.execute(listQuery);
    expect(result.items.map((i) => i.name).sort()).toEqual(["Meja Beta", "Sofa Alpha"]);
    expect(result.total).toBe(2);
    expect(result).toMatchObject({ page: 1, limit: 12 });
  });

  it("memakai harga varian visible termurah beserta harga coretnya, dan inStock dari varian visible", async () => {
    const s = setupCatalog();
    const { alpha } = await seedCatalog(s);
    // Tambah varian lebih murah (stok 0) dengan harga coret sendiri.
    await s.createVariant.execute(
      {
        productId: alpha.product.id,
        sku: "SOFA-001-GRY",
        price: 4_000_000,
        compareAtPrice: 4_900_000,
        visibility: "visible",
      },
      adminCtx(),
    );
    const sofa = (await s.listPublic.execute(listQuery)).items.find((i) => i.slug === "sofa-alpha");
    expect(sofa).toMatchObject({
      price: 4_000_000,
      compareAtPrice: 4_900_000,
      inStock: true,
      category: { slug: "sofa" },
    });
  });

  it("varian hidden tidak ikut harga dan stok; produk tanpa varian visible tidak tayang", async () => {
    const s = setupCatalog();
    const { alpha, beta } = await seedCatalog(s);
    const [blk, wht] = alpha.variants;
    await s.updateVariant.execute(
      { id: wht?.id ?? "", price: 100_000, visibility: "hidden" },
      adminCtx(),
    );
    expect(
      (await s.listPublic.execute(listQuery)).items.find((i) => i.slug === "sofa-alpha")?.price,
    ).toBe(4_500_000);
    await s.updateProduct.execute({ id: beta.product.id, status: "draft" }, adminCtx());
    expect((await s.listPublic.execute(listQuery)).items.map((i) => i.slug)).toEqual([
      "sofa-alpha",
    ]);
    const blkRow = s.store.variants.find((v) => v.id === blk?.id);
    if (blkRow) blkRow.visibility = "hidden";
    expect((await s.listPublic.execute(listQuery)).total).toBe(0);
  });

  it("produk stok 0 → inStock false; kategori draft atau terhapus menyembunyikan produknya", async () => {
    const s = setupCatalog();
    const { alpha, beta } = await seedCatalog(s);
    await s.adjustStock.execute(
      { variantId: beta.variants[0]?.id ?? "", quantity: -3, note: "habis dijual" },
      adminCtx(),
    );
    expect(
      (await s.listPublic.execute(listQuery)).items.find((i) => i.slug === "meja-beta")?.inStock,
    ).toBe(false);
    expect(
      (await s.listPublic.execute(listQuery)).items.find((i) => i.slug === "sofa-alpha")?.inStock,
    ).toBe(true);
    const alphaCategory = s.store.categories.find((c) => c.id === alpha.product.categoryId);
    if (alphaCategory) alphaCategory.status = "draft";
    expect((await s.listPublic.execute(listQuery)).items.map((i) => i.slug)).toEqual(["meja-beta"]);
    const betaCategory = s.store.categories.find((c) => c.id === beta.product.categoryId);
    if (betaCategory) betaCategory.deletedBy = "admin:x";
    expect((await s.listPublic.execute(listQuery)).total).toBe(0);
  });

  it("memfilter nama dan kategori, serta mengurutkan newest/price/name", async () => {
    const s = setupCatalog();
    await seedCatalog(s);
    expect(
      (await s.listPublic.execute({ ...listQuery, search: "MEJA" })).items.map((i) => i.slug),
    ).toEqual(["meja-beta"]);
    expect(
      (await s.listPublic.execute({ ...listQuery, categorySlug: "sofa" })).items.map((i) => i.slug),
    ).toEqual(["sofa-alpha"]);
    expect(
      (await s.listPublic.execute({ ...listQuery, sort: "newest" })).items.map((i) => i.slug),
    ).toEqual(["meja-beta", "sofa-alpha"]);
    expect(
      (await s.listPublic.execute({ ...listQuery, sort: "price_asc" })).items.map((i) => i.slug),
    ).toEqual(["meja-beta", "sofa-alpha"]);
    expect(
      (await s.listPublic.execute({ ...listQuery, sort: "price_desc" })).items.map((i) => i.slug),
    ).toEqual(["sofa-alpha", "meja-beta"]);
    expect(
      (await s.listPublic.execute({ ...listQuery, sort: "name" })).items.map((i) => i.slug),
    ).toEqual(["meja-beta", "sofa-alpha"]);
    const page2 = await s.listPublic.execute({ ...listQuery, limit: 1, page: 2 });
    expect(page2.items.map((i) => i.slug)).toEqual(["sofa-alpha"]);
    expect(page2.total).toBe(2);
  });

  it("membentuk URL gambar dari FileStorage.publicUrl; gambar pertama yang umum diutamakan", async () => {
    const s = setupCatalog();
    const { alpha } = await seedCatalog(s);
    s.repos.productImages.seed({
      productId: alpha.product.id,
      objectKey: "k/varian.png",
      variantId: alpha.variants[0]?.id ?? null,
      sortOrder: 0,
    });
    s.repos.productImages.seed({
      productId: alpha.product.id,
      objectKey: "k/umum.png",
      sortOrder: 5,
      altText: "Umum",
    });
    const sofa = (await s.listPublic.execute(listQuery)).items.find((i) => i.slug === "sofa-alpha");
    expect(sofa?.image).toEqual({ url: "http://storage.test/k/umum.png", altText: "Umum" });
    expect(
      (await s.listPublic.execute(listQuery)).items.find((i) => i.slug === "meja-beta")?.image,
    ).toBeNull();
  });

  it("respons tidak memuat kolom audit, baseSku, atau data internal", async () => {
    const s = setupCatalog();
    await seedCatalog(s);
    const json = JSON.stringify(await s.listPublic.execute(listQuery));
    for (const secret of [
      "createdBy",
      "updatedBy",
      "baseSku",
      'SOFA-001"',
      "minStockAlert",
      "admin:",
    ]) {
      expect(json).not.toContain(secret);
    }
  });
});

describe("GetPublicProductUseCase", () => {
  it("mengembalikan detail dengan dimensi, varian visible berurutan beserta stok, dan gambar terpisah", async () => {
    const s = setupCatalog();
    const { alpha } = await seedCatalog(s);
    const [blk, wht] = alpha.variants;
    s.repos.productImages.seed({
      productId: alpha.product.id,
      objectKey: "k/umum.png",
      sortOrder: 0,
    });
    s.repos.productImages.seed({
      productId: alpha.product.id,
      objectKey: "k/blk.png",
      variantId: blk?.id ?? null,
      sortOrder: 1,
      altText: "Hitam",
    });
    await s.updateProduct.execute(
      { id: alpha.product.id, materials: "Kulit", lengthCm: 200 },
      adminCtx(),
    );
    const detail = await s.getPublic.execute({ slug: "sofa-alpha" });
    expect(detail).toMatchObject({
      slug: "sofa-alpha",
      materials: "Kulit",
      category: { slug: "sofa" },
      dimensions: { weightGrams: 40_000, lengthCm: 200, widthCm: null, heightCm: null },
    });
    expect(detail.images).toEqual([{ url: "http://storage.test/k/umum.png", altText: null }]);
    expect(detail.variants.map((v) => [v.sku, v.stock, v.color?.name ?? null])).toEqual([
      ["SOFA-001-BLK", 5, "Hitam"],
      ["SOFA-001-WHT", 0, "Putih"],
    ]);
    expect(detail.variants[0]?.images).toEqual([
      { url: "http://storage.test/k/blk.png", altText: "Hitam" },
    ]);
    expect(detail.variants[1]?.images).toEqual([]);
    expect(wht).toBeDefined();
  });

  it("menyembunyikan varian hidden", async () => {
    const s = setupCatalog();
    const { alpha } = await seedCatalog(s);
    await s.updateVariant.execute(
      { id: alpha.variants[1]?.id ?? "", visibility: "hidden" },
      adminCtx(),
    );
    expect((await s.getPublic.execute({ slug: "sofa-alpha" })).variants.map((v) => v.sku)).toEqual([
      "SOFA-001-BLK",
    ]);
  });

  it("404 product not found untuk slug yang tidak ada, produk draft, kategori draft, atau tanpa varian visible", async () => {
    const s = setupCatalog();
    const { alpha, draft } = await seedCatalog(s);
    const missing = await s.getPublic.execute({ slug: "tidak-ada" }).catch((e: unknown) => e);
    expect(missing).toBeInstanceOf(NotFoundError);
    expect((missing as Error).message).toBe("product not found");
    await expect(s.getPublic.execute({ slug: draft.product.slug })).rejects.toBeInstanceOf(
      NotFoundError,
    );
    const category = s.store.categories.find((c) => c.id === alpha.product.categoryId);
    if (category) category.status = "draft";
    await expect(s.getPublic.execute({ slug: "sofa-alpha" })).rejects.toBeInstanceOf(NotFoundError);
  });

  it("produk terhapus tidak tampil", async () => {
    const s = setupCatalog();
    const { alpha } = await seedCatalog(s);
    await s.deleteProduct.execute({ id: alpha.product.id }, adminCtx());
    await expect(s.getPublic.execute({ slug: "sofa-alpha" })).rejects.toBeInstanceOf(NotFoundError);
  });
});

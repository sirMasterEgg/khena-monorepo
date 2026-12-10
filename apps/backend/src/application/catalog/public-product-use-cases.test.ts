import { describe, expect, it } from "bun:test";
import {
  type CatalogSetup,
  productInput,
  setupCatalog,
} from "../../../tests/helpers/catalog-setup";
import { adminCtx } from "../../../tests/helpers/contexts";
import { addMedia } from "../../../tests/helpers/media-fixtures";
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
        discountPercent: 20,
        visibility: "visible",
      },
      adminCtx(),
    );
    const sofa = (await s.listPublic.execute(listQuery)).items.find((i) => i.slug === "sofa-alpha");
    // Bentuk lama: price = sebelum diskon, priceAfterDiscount = harga bayar.
    expect(sofa).toMatchObject({
      price: 5_000_000,
      discountPercent: 20,
      priceAfterDiscount: 4_000_000,
      stock: 5,
      inStock: true,
      sku: "SOFA-001",
      baseSku: "SOFA-001",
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
      (await s.listPublic.execute(listQuery)).items.find((i) => i.slug === "sofa-alpha")
        ?.priceAfterDiscount,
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
    expect(sofa?.image).toBe("http://storage.test/k/umum.png");
    expect(sofa?.imageAlt).toBe("Umum");
    expect(
      (await s.listPublic.execute(listQuery)).items.find((i) => i.slug === "meja-beta")?.image,
    ).toBeNull();
  });

  it("respons tidak memuat kolom audit, harga modal, atau data internal", async () => {
    const s = setupCatalog();
    await seedCatalog(s);
    const json = JSON.stringify(await s.listPublic.execute(listQuery));
    for (const secret of [
      "createdBy",
      "updatedBy",
      "capitalPrice",
      "marketplacePrice",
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
      { id: alpha.product.id, materials: "Kulit", depthCm: 200 },
      adminCtx(),
    );
    const detail = await s.getPublic.execute({ key: "sofa-alpha" });
    expect(detail).toMatchObject({
      slug: "sofa-alpha",
      sku: "SOFA-001",
      materialAndCare: { materials: "Kulit", careInstructions: [] },
      category: { slug: "sofa" },
      dimensions: {
        product: { width: null, depth: 200, height: null, weight: 40_000, image: null },
        box: { width: null, depth: null, height: null, weight: null, image: null },
      },
      media: [],
    });
    expect(detail.variants.map((v) => [v.sku, v.stock, v.color?.name ?? null])).toEqual([
      ["SOFA-001-BLK", 5, "Hitam"],
      ["SOFA-001-WHT", 0, "Putih"],
    ]);
    expect(detail.variants[0]?.images).toEqual(["http://storage.test/k/blk.png"]);
    // Varian tanpa gambar sendiri memakai gambar umum produk.
    expect(detail.variants[1]?.images).toEqual(["http://storage.test/k/umum.png"]);
    expect(wht).toBeDefined();
  });

  it("menyembunyikan varian hidden", async () => {
    const s = setupCatalog();
    const { alpha } = await seedCatalog(s);
    await s.updateVariant.execute(
      { id: alpha.variants[1]?.id ?? "", visibility: "hidden" },
      adminCtx(),
    );
    expect((await s.getPublic.execute({ key: "sofa-alpha" })).variants.map((v) => v.sku)).toEqual([
      "SOFA-001-BLK",
    ]);
  });

  it("404 product not found untuk slug yang tidak ada, produk draft, kategori draft, atau tanpa varian visible", async () => {
    const s = setupCatalog();
    const { alpha, draft } = await seedCatalog(s);
    const missing = await s.getPublic.execute({ key: "tidak-ada" }).catch((e: unknown) => e);
    expect(missing).toBeInstanceOf(NotFoundError);
    expect((missing as Error).message).toBe("product not found");
    await expect(s.getPublic.execute({ key: draft.product.slug })).rejects.toBeInstanceOf(
      NotFoundError,
    );
    const category = s.store.categories.find((c) => c.id === alpha.product.categoryId);
    if (category) category.status = "draft";
    await expect(s.getPublic.execute({ key: "sofa-alpha" })).rejects.toBeInstanceOf(NotFoundError);
  });

  it("produk terhapus tidak tampil", async () => {
    const s = setupCatalog();
    const { alpha } = await seedCatalog(s);
    await s.deleteProduct.execute({ id: alpha.product.id }, adminCtx());
    await expect(s.getPublic.execute({ key: "sofa-alpha" })).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("kompatibilitas storefront lama (instruksi 11 §6)", () => {
  it("base SKU (huruf kecil pun) dan slug sama-sama menemukan produk yang sama; id lewat jalur sendiri", async () => {
    const s = setupCatalog();
    const { alpha } = await seedCatalog(s);
    const bySku = await s.getPublic.execute({ key: "sofa-001" });
    const bySlug = await s.getPublic.execute({ key: "sofa-alpha" });
    expect(bySku.id).toBe(bySlug.id);
    expect(bySku.sku).toBe("SOFA-001");
    expect((await s.getPublicById.execute({ id: alpha.product.id })).slug).toBe("sofa-alpha");
    await expect(s.getPublicById.execute({ id: "nope" })).rejects.toBeInstanceOf(NotFoundError);
    await expect(s.getPublic.execute({ key: "TIDAK-ADA" })).rejects.toBeInstanceOf(NotFoundError);
  });

  it("detail memuat dimensi dus + gambarnya, care instruction, showcase, dan swatch warna", async () => {
    const s = setupCatalog();
    const { alpha } = await seedCatalog(s);
    for (const id of ["m-dim", "m-box", "m-show", "m-swatch"]) addMedia(s.access.mediaStore, id);
    const store = s.store;
    const product = store.products.find((p) => p.id === alpha.product.id);
    Object.assign(product ?? {}, {
      productDimensionMediaId: "m-dim",
      boxDimensionMediaId: "m-box",
      boxWidthCm: 210,
      boxWeightGrams: 45_000,
    });
    store.careInstructions.push(
      { id: "c2", instruction: "Lap kering", sortOrder: 2 },
      { id: "c1", instruction: "Hindari matahari", sortOrder: 1 },
    );
    store.productCareInstructions.push(
      { id: "l1", productId: alpha.product.id, careInstructionId: "c2", deletedBy: null },
      { id: "l2", productId: alpha.product.id, careInstructionId: "c1", deletedBy: null },
    );
    store.productMedia.push({
      id: "pm1",
      productId: alpha.product.id,
      mediaId: "m-show",
      sortOrder: 0,
      deletedBy: null,
    });
    const hitam = s.store.colors.find((c) => c.name === "Hitam");
    if (hitam) hitam.swatchMediaId = "m-swatch";

    const detail = await s.getPublic.execute({ key: "SOFA-001" });
    expect(detail.materialAndCare.careInstructions).toEqual(["Hindari matahari", "Lap kering"]);
    expect(detail.media).toEqual(["http://storage.test/media/m-show.png"]);
    expect(detail.dimensions.product.image).toBe("http://storage.test/media/m-dim.png");
    expect(detail.dimensions.box).toMatchObject({
      width: 210,
      weight: 45_000,
      image: "http://storage.test/media/m-box.png",
    });
    expect(detail.variants[0]?.color).toMatchObject({
      name: "Hitam",
      swatch: "http://storage.test/media/m-swatch.png",
    });
    expect(detail.variants[1]?.color?.swatch).toBeNull();
  });

  it("harga sebelum diskon benar di detail; varian hidden tidak muncul; stok berupa angka", async () => {
    const s = setupCatalog();
    const { alpha } = await seedCatalog(s);
    await s.updateVariant.execute(
      { id: alpha.variants[0]?.id ?? "", discountPercent: 10 },
      adminCtx(),
    );
    await s.updateVariant.execute(
      { id: alpha.variants[1]?.id ?? "", visibility: "hidden" },
      adminCtx(),
    );
    const detail = await s.getPublic.execute({ key: "SOFA-001" });
    expect(detail.variants).toHaveLength(1);
    expect(detail.variants[0]).toMatchObject({
      price: 5_000_000,
      discountPercent: 10,
      priceAfterDiscount: 4_500_000,
      stock: 5,
    });
  });

  it("filter room, color, harga, dan sort price/name gaya lama", async () => {
    const s = setupCatalog();
    await seedCatalog(s);
    const room = s.store.roomTypes[0]?.slug ?? "";
    const all = await s.listPublic.execute({ ...listQuery, roomSlug: room });
    expect(all.total).toBe(2);
    expect((await s.listPublic.execute({ ...listQuery, roomSlug: "lain" })).total).toBe(0);
    expect(
      (await s.listPublic.execute({ ...listQuery, minPrice: 4_000_000 })).items.map((i) => i.slug),
    ).toEqual(["sofa-alpha"]);
    expect(
      (await s.listPublic.execute({ ...listQuery, maxPrice: 3_000_000 })).items.map((i) => i.slug),
    ).toEqual(["meja-beta"]);
    expect(
      (await s.listPublic.execute({ ...listQuery, colorId: s.black.id })).items.map((i) => i.slug),
    ).toEqual(["sofa-alpha"]);
    expect(
      (await s.listPublic.execute({ ...listQuery, sort: "name_desc" })).items.map((i) => i.slug),
    ).toEqual(["sofa-alpha", "meja-beta"]);
  });

  it("room type terhapus menyembunyikan produknya", async () => {
    const s = setupCatalog();
    await seedCatalog(s);
    for (const room of s.store.roomTypes) room.deletedBy = "admin:x";
    expect((await s.listPublic.execute(listQuery)).total).toBe(0);
    await expect(s.getPublic.execute({ key: "SOFA-001" })).rejects.toBeInstanceOf(NotFoundError);
  });

  it("collection hanya tampil kalau published; produk terkait dari collection dulu lalu kategori", async () => {
    const s = setupCatalog();
    const { alpha, beta } = await seedCatalog(s);
    const sofa2 = await s.createProduct.execute(
      productInput(s, {
        name: "Sofa Gamma",
        baseSku: "SOFA-002",
        variants: [{ sku: "SOFA-002-A", price: 1_000_000, visibility: "visible", initialStock: 0 }],
      }),
      adminCtx(),
    );
    const now = new Date();
    const audit = {
      createdAt: now,
      createdBy: "t",
      updatedAt: now,
      updatedBy: "t",
      deletedBy: null,
    };
    const add = (id: string, status: "published" | "draft", variantIds: string[]) => {
      s.store.collections.push({
        id,
        name: `Koleksi ${id}`,
        slug: id,
        description: null,
        coverMediaId: null,
        bannerMediaId: null,
        status,
        ...audit,
      });
      for (const [i, variantId] of variantIds.entries()) {
        s.store.collectionItems.push({
          id: `${id}-${i}`,
          collectionId: id,
          variantId,
          sortOrder: i,
          ...audit,
        });
      }
    };
    add("sig", "published", [alpha.variants[0]?.id ?? "", beta.variants[0]?.id ?? ""]);
    add("draft", "draft", [sofa2.variants[0]?.id ?? ""]);
    addMedia(s.access.mediaStore, "m-cover");
    const first = s.store.collections[0];
    if (first) first.coverMediaId = "m-cover";

    const collections = await s.listCollections.execute({ page: 1, limit: 10 });
    expect(collections.items.map((c) => c.slug)).toEqual(["sig"]);
    expect(collections.items[0]).toMatchObject({
      totalProducts: 2,
      hasSoldOutProduct: false,
      coverImage: "http://storage.test/media/m-cover.png",
      heroImage: null,
    });

    const related = await s.related.execute({ key: "SOFA-001" });
    // Meja Beta satu collection (published) → dulu; Sofa Gamma sekategori → menyusul.
    expect(related.map((r) => r.slug)).toEqual(["meja-beta", "sofa-gamma"]);
    await expect(s.related.execute({ key: "nope" })).rejects.toBeInstanceOf(NotFoundError);
  });
});

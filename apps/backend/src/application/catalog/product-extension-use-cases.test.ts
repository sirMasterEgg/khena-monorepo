import { describe, expect, it } from "bun:test";
import { productInput, setupCatalog } from "../../../tests/helpers/catalog-setup";
import { adminCtx } from "../../../tests/helpers/contexts";
import { addMedia } from "../../../tests/helpers/media-fixtures";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";

function withCare(s: ReturnType<typeof setupCatalog>) {
  s.store.careInstructions.push(
    { id: "care-1", instruction: "Lap dengan kain lembap", sortOrder: 1 },
    { id: "care-2", instruction: "Hindari sinar matahari", sortOrder: 2 },
  );
}

describe("CreateProductUseCase (perluasan)", () => {
  it("menyimpan dimensi produk/dus, showcase, care instruction, harga modal, diskon, dan gambar varian", async () => {
    const s = setupCatalog();
    withCare(s);
    for (const id of ["m-dim", "m-box", "m-show-1", "m-show-2", "m-img-1", "m-img-2"]) {
      addMedia(s.access.mediaStore, id);
    }
    const detail = await s.createProduct.execute(
      productInput(s, {
        weightGrams: undefined,
        productDimension: {
          widthCm: 200,
          depthCm: 90,
          heightCm: 80,
          weightGrams: 40_000,
          mediaId: "m-dim",
        },
        boxDimension: {
          widthCm: 210,
          depthCm: 100,
          heightCm: 90,
          weightGrams: 45_000,
          mediaId: "m-box",
        },
        careInstructionIds: ["care-2", "care-1"],
        mediaIds: ["m-show-2", "m-show-1"],
        variants: [
          {
            sku: "SOFA-001-BLK",
            price: 4_500_000,
            discountPercent: 10,
            capitalPrice: 2_700_000,
            marketplacePrice: 4_800_000,
            visibility: "visible",
            imageMediaIds: ["m-img-2", "m-img-1"],
          },
        ],
      }),
      adminCtx("a-1"),
    );
    expect(detail.product).toMatchObject({
      weightGrams: 40_000,
      widthCm: 200,
      depthCm: 90,
      heightCm: 80,
      productDimensionMediaId: "m-dim",
      boxWidthCm: 210,
      boxDepthCm: 100,
      boxHeightCm: 90,
      boxWeightGrams: 45_000,
      boxDimensionMediaId: "m-box",
    });
    expect(detail.showcase.map((m) => m.id)).toEqual(["m-show-2", "m-show-1"]);
    expect(detail.careInstructions.map((c) => c.id).sort()).toEqual(["care-1", "care-2"]);
    expect(detail.productDimensionMedia?.id).toBe("m-dim");
    expect(detail.boxDimensionMedia?.id).toBe("m-box");
    expect(detail.variants[0]).toMatchObject({
      price: 4_500_000,
      discountPercent: 10,
      compareAtPrice: 5_000_000,
      capitalPrice: 2_700_000,
      marketplacePrice: 4_800_000,
    });
    expect(detail.images.map((i) => [i.mediaId, i.sortOrder])).toEqual([
      ["m-img-2", 0],
      ["m-img-1", 1],
    ]);
    // objectKey disalin dari media
    expect(detail.images[0]?.url).toBe("http://storage.test/media/m-img-2.png");
  });

  it("menolak media bukan gambar ready, care instruction tidak ada, dan collection tidak ada", async () => {
    const s = setupCatalog();
    addMedia(s.access.mediaStore, "pending", { status: "pending" });
    addMedia(s.access.mediaStore, "pdf", { type: "document", mimeType: "application/pdf" });
    for (const id of ["pending", "pdf", "missing"]) {
      await expect(
        s.createProduct.execute(productInput(s, { mediaIds: [id] }), adminCtx()),
      ).rejects.toMatchObject({ message: "media must be a ready image" });
    }
    await expect(
      s.createProduct.execute(productInput(s, { careInstructionIds: ["nope"] }), adminCtx()),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      s.createProduct.execute(productInput(s, { collectionId: "nope" }), adminCtx()),
    ).rejects.toMatchObject({ message: "collection not found" });
    await expect(
      s.createProduct.execute(productInput(s, { mediaIds: ["a", "a"] }), adminCtx()),
    ).rejects.toBeInstanceOf(BusinessRuleError);
    expect(s.store.products).toHaveLength(0);
  });

  it("varian baru ikut ditambahkan ke collection yang dipilih", async () => {
    const s = setupCatalog();
    const collection = await s.access.collections.create(
      {
        id: "col-1",
        name: "Signature",
        slug: "signature",
        description: null,
        coverMediaId: null,
        bannerMediaId: null,
        status: "published",
      },
      { kind: "system" },
    );
    const detail = await s.createProduct.execute(
      productInput(s, { collectionId: collection.id }),
      adminCtx(),
    );
    const items = await s.access.collections.listItems(collection.id);
    expect(items.map((i) => i.variantId)).toEqual(detail.variants.map((v) => v.id));
  });
});

describe("UpdateProductUseCase (varian dan relasi)", () => {
  it("PATCH variants: ubah satu, tambah satu, hapus satu dalam satu panggilan", async () => {
    const s = setupCatalog();
    const created = await s.createProduct.execute(productInput(s), adminCtx("a-1"));
    const [blk, wht] = created.variants;
    if (!blk || !wht) throw new Error("varian contoh tidak ada");

    const updated = await s.updateProduct.execute(
      {
        id: created.product.id,
        variants: [
          { id: blk.id, price: 4_000_000, discountPercent: 20, capitalPrice: 1_000_000 },
          { sku: "SOFA-001-GRY", price: 3_900_000, visibility: "visible", initialStock: 3 },
        ],
      },
      adminCtx("a-2"),
    );
    const bySku = new Map(updated.variants.map((v) => [v.sku, v]));
    expect([...bySku.keys()].sort()).toEqual(["SOFA-001-BLK", "SOFA-001-GRY"]);
    expect(bySku.get("SOFA-001-BLK")).toMatchObject({
      id: blk.id,
      price: 4_000_000,
      compareAtPrice: 5_000_000,
      capitalPrice: 1_000_000,
      stock: 5,
    });
    expect(bySku.get("SOFA-001-GRY")).toMatchObject({ stock: 3, createdBy: "admin:a-2" });
    expect(s.store.variants.find((v) => v.id === wht.id)?.deletedBy).toBe("admin:a-2");
  });

  it("menolak daftar varian kosong, varian milik produk lain, dan SKU dobel/sudah dipakai", async () => {
    const s = setupCatalog();
    const created = await s.createProduct.execute(productInput(s), adminCtx());
    await expect(
      s.updateProduct.execute({ id: created.product.id, variants: [] }, adminCtx()),
    ).rejects.toThrow("product requires at least one variant");
    await expect(
      s.updateProduct.execute(
        { id: created.product.id, variants: [{ id: "bukan-miliknya", price: 1000 }] },
        adminCtx(),
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      s.updateProduct.execute(
        {
          id: created.product.id,
          variants: [
            { sku: "SOFA-001-X", price: 1000, visibility: "visible" },
            { sku: "SOFA-001-X", price: 1000, visibility: "visible" },
          ],
        },
        adminCtx(),
      ),
    ).rejects.toThrow("duplicate variant sku in request");
    const other = await s.createProduct.execute(
      productInput(s, {
        name: "Meja",
        baseSku: "MEJA-001",
        variants: [{ sku: "MEJA-001-A", price: 1000, visibility: "visible" }],
      }),
      adminCtx(),
    );
    await expect(
      s.updateProduct.execute(
        {
          id: other.product.id,
          variants: [{ sku: "SOFA-001-BLK", price: 1000, visibility: "visible" }],
        },
        adminCtx(),
      ),
    ).rejects.toBeInstanceOf(BusinessRuleError);
    // SKU boleh bertukar tempat di dalam produk yang sama (varian lama diganti nama, SKU lamanya dipakai varian baru).
    const swapped = await s.updateProduct.execute(
      {
        id: other.product.id,
        variants: [
          { id: other.variants[0]?.id, sku: "MEJA-001-B" },
          { sku: "MEJA-001-A", price: 1000, visibility: "visible" },
        ],
      },
      adminCtx(),
    );
    expect(swapped.variants.map((v) => v.sku).sort()).toEqual(["MEJA-001-A", "MEJA-001-B"]);
    // varian baru wajib lengkap
    await expect(
      s.updateProduct.execute(
        { id: other.product.id, variants: [{ id: other.variants[0]?.id }, { price: 1000 }] },
        adminCtx(),
      ),
    ).rejects.toThrow("new variant requires sku, price, and visibility");
  });

  it("produk published tidak boleh berakhir tanpa varian visible", async () => {
    const s = setupCatalog();
    const created = await s.createProduct.execute(productInput(s), adminCtx());
    await expect(
      s.updateProduct.execute(
        {
          id: created.product.id,
          variants: [{ sku: "SOFA-001-NEW", price: 1000, visibility: "hidden" }],
        },
        adminCtx(),
      ),
    ).rejects.toThrow("published product requires a visible variant");
    expect(s.store.variants.filter((v) => v.deletedBy === null)).toHaveLength(2);
  });

  it("mengganti showcase, care instruction, dan gambar media varian (replace)", async () => {
    const s = setupCatalog();
    withCare(s);
    for (const id of ["m-1", "m-2", "m-3"]) addMedia(s.access.mediaStore, id);
    const created = await s.createProduct.execute(
      productInput(s, { mediaIds: ["m-1"], careInstructionIds: ["care-1"] }),
      adminCtx(),
    );
    const blk = created.variants[0];
    const updated = await s.updateProduct.execute(
      {
        id: created.product.id,
        mediaIds: ["m-3", "m-2"],
        careInstructionIds: ["care-2"],
        variants: created.variants.map((v) =>
          v.id === blk?.id ? { id: v.id, imageMediaIds: ["m-2"] } : { id: v.id },
        ),
        productDimension: { mediaId: "m-1" },
        boxDimension: { weightGrams: 50_000 },
      },
      adminCtx(),
    );
    expect(updated.showcase.map((m) => m.id)).toEqual(["m-3", "m-2"]);
    expect(updated.careInstructions.map((c) => c.id)).toEqual(["care-2"]);
    expect(updated.images.map((i) => [i.variantId, i.mediaId])).toEqual([[blk?.id ?? null, "m-2"]]);
    expect(updated.product).toMatchObject({
      productDimensionMediaId: "m-1",
      boxWeightGrams: 50_000,
    });

    const cleared = await s.updateProduct.execute(
      {
        id: created.product.id,
        mediaIds: [],
        variants: created.variants.map((v) => ({ id: v.id, imageMediaIds: [] })),
      },
      adminCtx(),
    );
    expect(cleared.showcase).toEqual([]);
    expect(cleared.images).toEqual([]);
  });

  it("menolak base sku/slug bentrok tetap berlaku", async () => {
    const s = setupCatalog();
    const a = await s.createProduct.execute(productInput(s), adminCtx());
    const b = await s.createProduct.execute(
      productInput(s, {
        name: "Meja",
        baseSku: "MEJA-001",
        variants: [{ sku: "MEJA-001-A", price: 1000, visibility: "visible" }],
      }),
      adminCtx(),
    );
    await expect(
      s.updateProduct.execute({ id: b.product.id, slug: a.product.slug }, adminCtx()),
    ).rejects.toBeInstanceOf(ConflictError);
  });
});

describe("ProductStatsUseCase dan sort daftar", () => {
  it("menghitung total, stok, habis, dan per status", async () => {
    const s = setupCatalog();
    await s.createProduct.execute(productInput(s), adminCtx()); // published, stok 5
    await s.createProduct.execute(
      productInput(s, {
        name: "Meja",
        baseSku: "MEJA-001",
        status: "draft",
        variants: [{ sku: "MEJA-001-A", price: 1000, visibility: "hidden" }],
      }),
      adminCtx(),
    );
    expect(await s.productStats.execute()).toEqual({
      totalProducts: 2,
      totalInventory: 5,
      totalOutOfStock: 1,
      totalPublished: 1,
      totalDraft: 1,
      totalScheduled: 0,
      totalArchived: 0,
    });
    const byName = await s.listProducts.execute({ page: 1, limit: 10, sort: "name", order: "asc" });
    expect(byName.items.map((i) => i.name)).toEqual(["Meja", "Sofa Alpha"]);
    const byStatus = await s.listProducts.execute({
      page: 1,
      limit: 10,
      sort: "status",
      order: "desc",
    });
    expect(byStatus.items.map((i) => i.status)).toEqual(["published", "draft"]);
  });
});

describe("ongkir: berat kirim memakai berat dus bila ada", () => {
  it("findPurchasableBySkus mengembalikan boxWeightGrams ?? weightGrams", async () => {
    const s = setupCatalog();
    const withBox = await s.createProduct.execute(
      productInput(s, { boxDimension: { weightGrams: 45_000 } }),
      adminCtx(),
    );
    const without = await s.createProduct.execute(
      productInput(s, {
        name: "Meja",
        baseSku: "MEJA-001",
        weightGrams: 12_000,
        variants: [{ sku: "MEJA-001-A", price: 1000, visibility: "visible" }],
      }),
      adminCtx(),
    );
    expect(withBox.product.boxWeightGrams).toBe(45_000);
    const rows = await s.repos.variants.findPurchasableBySkus(["SOFA-001-BLK", "MEJA-001-A"]);
    const weight = Object.fromEntries(rows.map((r) => [r.sku, r.weightGrams]));
    expect(weight).toEqual({ "SOFA-001-BLK": 45_000, "MEJA-001-A": 12_000 });
    expect(without.product.boxWeightGrams).toBeNull();
  });
});

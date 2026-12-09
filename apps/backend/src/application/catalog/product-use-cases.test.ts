import { describe, expect, it } from "bun:test";
import { productInput, setupCatalog } from "../../../tests/helpers/catalog-setup";
import { adminCtx } from "../../../tests/helpers/contexts";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";

describe("CreateProductUseCase", () => {
  it("membuat produk, varian, dan ledger stok awal dengan actor di semua baris", async () => {
    const s = setupCatalog();
    const detail = await s.createProduct.execute(productInput(s), adminCtx("a-1"));

    expect(detail.product).toMatchObject({
      name: "Sofa Alpha",
      slug: "sofa-alpha",
      baseSku: "SOFA-001",
      status: "published",
      createdBy: "admin:a-1",
      category: { id: s.sofa.id, name: "Sofa" },
    });
    expect(detail.variants.map((v) => [v.sku, v.stock, v.sortOrder, v.createdBy])).toEqual([
      ["SOFA-001-BLK", 5, 0, "admin:a-1"],
      ["SOFA-001-WHT", 0, 1, "admin:a-1"],
    ]);
    expect(detail.variants[0]?.color).toEqual({
      id: s.black.id,
      name: "Hitam",
      hexCode: "#000000",
    });
    // Hanya varian bersaldo > 0 yang punya baris ledger.
    expect(s.store.movements).toHaveLength(1);
    expect(s.store.movements[0]).toMatchObject({
      quantity: 5,
      reason: "initial",
      createdBy: "admin:a-1",
    });
  });

  it("menormalisasi SKU ke huruf besar dan memakai slug custom", async () => {
    const s = setupCatalog();
    const detail = await s.createProduct.execute(
      productInput(s, {
        baseSku: "sofa-001",
        slug: "sofa-khusus",
        variants: [{ sku: "sofa-001-blk", price: 1000, visibility: "visible" }],
      }),
      adminCtx(),
    );
    expect(detail.product).toMatchObject({ baseSku: "SOFA-001", slug: "sofa-khusus" });
    expect(detail.variants[0]?.sku).toBe("SOFA-001-BLK");
  });

  const invalid: [string, Record<string, unknown>, string][] = [
    ["base sku tidak valid", { baseSku: "sofa 001" }, "invalid base sku"],
    ["berat tidak valid", { weightGrams: 0 }, "invalid weight"],
    ["dimensi tidak valid", { lengthCm: -1 }, "invalid dimension"],
    ["slug tidak valid", { slug: "Slug Salah" }, "invalid slug"],
    ["tanpa varian", { variants: [] }, "product requires at least one variant"],
    [
      "SKU varian tidak diawali base sku",
      { variants: [{ sku: "MEJA-001-BLK", price: 1000, visibility: "visible" }] },
      "variant sku must start with SOFA-001-",
    ],
    [
      "SKU varian dobel",
      {
        variants: [
          { sku: "SOFA-001-A", price: 1000, visibility: "visible" },
          { sku: "sofa-001-a", price: 1000, visibility: "visible" },
        ],
      },
      "duplicate variant sku in request",
    ],
    [
      "harga nol",
      { variants: [{ sku: "SOFA-001-A", price: 0, visibility: "visible" }] },
      "invalid price",
    ],
    [
      "harga coret tidak lebih besar",
      {
        variants: [{ sku: "SOFA-001-A", price: 1000, compareAtPrice: 1000, visibility: "visible" }],
      },
      "compare at price must be greater than price",
    ],
    [
      "stok awal negatif",
      { variants: [{ sku: "SOFA-001-A", price: 1000, visibility: "visible", initialStock: -1 }] },
      "invalid quantity",
    ],
    [
      "published tanpa varian visible",
      { status: "published", variants: [{ sku: "SOFA-001-A", price: 1000, visibility: "hidden" }] },
      "published product requires a visible variant",
    ],
  ];
  for (const [label, overrides, message] of invalid) {
    it(`menolak ${label} tanpa menyimpan apa pun`, async () => {
      const s = setupCatalog();
      const error = await s.createProduct
        .execute(productInput(s, overrides), adminCtx())
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(BusinessRuleError);
      expect((error as Error).message).toBe(message);
      expect(s.store.products).toHaveLength(0);
      expect(s.store.variants).toHaveLength(0);
      expect(s.store.movements).toHaveLength(0);
    });
  }

  it("draft boleh tanpa varian visible", async () => {
    const s = setupCatalog();
    const detail = await s.createProduct.execute(
      productInput(s, {
        status: "draft",
        variants: [{ sku: "SOFA-001-A", price: 1000, visibility: "hidden" }],
      }),
      adminCtx(),
    );
    expect(detail.product.status).toBe("draft");
  });

  it("menolak kategori dan warna yang tidak ada", async () => {
    const s = setupCatalog();
    const noCategory = await s.createProduct
      .execute(productInput(s, { categoryId: "nope" }), adminCtx())
      .catch((e: unknown) => e);
    expect(noCategory).toBeInstanceOf(NotFoundError);
    expect((noCategory as Error).message).toBe("category not found");
    const noColor = await s.createProduct
      .execute(
        productInput(s, {
          variants: [{ sku: "SOFA-001-A", colorId: "nope", price: 1000, visibility: "visible" }],
        }),
        adminCtx(),
      )
      .catch((e: unknown) => e);
    expect(noColor).toBeInstanceOf(NotFoundError);
    expect((noColor as Error).message).toBe("color not found");
  });

  it("menolak slug, base sku, dan SKU varian yang sudah dipakai (409)", async () => {
    const s = setupCatalog();
    await s.createProduct.execute(productInput(s), adminCtx());
    const slug = await s.createProduct
      .execute(
        productInput(s, {
          baseSku: "SOFA-002",
          variants: [{ sku: "SOFA-002-A", price: 1000, visibility: "visible" }],
        }),
        adminCtx(),
      )
      .catch((e: unknown) => e);
    expect(slug).toBeInstanceOf(ConflictError);
    expect((slug as Error).message).toBe("slug already exists");

    const baseSku = await s.createProduct
      .execute(
        productInput(s, {
          name: "Sofa Lain",
          variants: [{ sku: "SOFA-001-X", price: 1000, visibility: "visible" }],
        }),
        adminCtx(),
      )
      .catch((e: unknown) => e);
    expect((baseSku as Error).message).toBe("base sku already exists");

    // SKU varian yang sudah dipakai produk lain (disisipkan langsung ke store).
    s.repos.variants.seed({ productId: "produk-lain", sku: "SOFA-009-BLK" });
    const sku = await s.createProduct
      .execute(
        productInput(s, {
          name: "Sofa Baru",
          baseSku: "SOFA-009",
          variants: [{ sku: "SOFA-009-BLK", price: 1000, visibility: "visible" }],
        }),
        adminCtx(),
      )
      .catch((e: unknown) => e);
    expect(sku).toBeInstanceOf(ConflictError);
    expect((sku as Error).message).toBe("sku already exists");
  });

  it("slug, base sku, dan SKU dari produk yang sudah dihapus boleh dipakai lagi", async () => {
    const s = setupCatalog();
    const first = await s.createProduct.execute(productInput(s), adminCtx());
    await s.deleteProduct.execute({ id: first.product.id }, adminCtx());
    await expect(s.createProduct.execute(productInput(s), adminCtx())).resolves.toBeDefined();
  });
});

describe("UpdateProductUseCase", () => {
  async function created(s: ReturnType<typeof setupCatalog>) {
    return (await s.createProduct.execute(productInput(s, { status: "draft" }), adminCtx("a-1")))
      .product;
  }

  it("mengubah field produk dan mencatat updatedBy, tanpa mengubah createdBy", async () => {
    const s = setupCatalog();
    const product = await created(s);
    const detail = await s.updateProduct.execute(
      {
        id: product.id,
        name: "Sofa Alpha 2",
        description: "Baru",
        materials: "Kulit",
        weightGrams: 41_000,
        lengthCm: 200,
        minStockAlert: 2,
      },
      adminCtx("a-2"),
    );
    expect(detail.product).toMatchObject({
      name: "Sofa Alpha 2",
      description: "Baru",
      materials: "Kulit",
      weightGrams: 41_000,
      lengthCm: 200,
      minStockAlert: 2,
      slug: "sofa-alpha",
      createdBy: "admin:a-1",
      updatedBy: "admin:a-2",
    });
    expect(detail.variants).toHaveLength(2);
  });

  it("mengganti kategori dan menolak kategori yang tidak ada", async () => {
    const s = setupCatalog();
    const product = await created(s);
    const meja = s.repos.categories.seed({ name: "Meja", slug: "meja" });
    expect(
      (await s.updateProduct.execute({ id: product.id, categoryId: meja.id }, adminCtx())).product
        .category.name,
    ).toBe("Meja");
    await expect(
      s.updateProduct.execute({ id: product.id, categoryId: "nope" }, adminCtx()),
    ).rejects.toThrow("category not found");
  });

  it("menolak produk yang tidak ada", async () => {
    const s = setupCatalog();
    await expect(
      s.updateProduct.execute({ id: "nope", name: "X" }, adminCtx()),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("menolak slug milik produk lain dan menerima slug sendiri", async () => {
    const s = setupCatalog();
    const product = await created(s);
    s.repos.products.seed({
      categoryId: s.sofa.id,
      name: "Meja",
      slug: "meja",
      baseSku: "MEJA-001",
    });
    await expect(
      s.updateProduct.execute({ id: product.id, slug: "meja" }, adminCtx()),
    ).rejects.toBeInstanceOf(ConflictError);
    await expect(
      s.updateProduct.execute({ id: product.id, slug: "Slug Salah" }, adminCtx()),
    ).rejects.toBeInstanceOf(BusinessRuleError);
    expect(
      (await s.updateProduct.execute({ id: product.id, slug: "sofa-alpha" }, adminCtx())).product
        .slug,
    ).toBe("sofa-alpha");
  });

  it("menolak mengubah base sku kalau sudah punya varian, tapi base sku yang sama diterima", async () => {
    const s = setupCatalog();
    const product = await created(s);
    const error = await s.updateProduct
      .execute({ id: product.id, baseSku: "SOFA-777" }, adminCtx())
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BusinessRuleError);
    expect((error as Error).message).toBe("base sku cannot be changed");
    await expect(
      s.updateProduct.execute({ id: product.id, baseSku: "sofa-001" }, adminCtx()),
    ).resolves.toBeDefined();
  });

  it("mengubah base sku produk tanpa varian, dengan validasi dan cek duplikat", async () => {
    const s = setupCatalog();
    const bare = s.repos.products.seed({
      categoryId: s.sofa.id,
      name: "Kosong",
      baseSku: "KOSONG-1",
    });
    s.repos.products.seed({ categoryId: s.sofa.id, name: "Lain", baseSku: "LAIN-1" });
    await expect(
      s.updateProduct.execute({ id: bare.id, baseSku: "bad sku" }, adminCtx()),
    ).rejects.toThrow("invalid base sku");
    await expect(
      s.updateProduct.execute({ id: bare.id, baseSku: "lain-1" }, adminCtx()),
    ).rejects.toThrow("base sku already exists");
    expect(
      (await s.updateProduct.execute({ id: bare.id, baseSku: "baru-1" }, adminCtx())).product
        .baseSku,
    ).toBe("BARU-1");
  });

  it("status published mensyaratkan varian visible", async () => {
    const s = setupCatalog();
    const bare = s.repos.products.seed({
      categoryId: s.sofa.id,
      name: "Kosong",
      baseSku: "KOSONG-1",
    });
    const error = await s.updateProduct
      .execute({ id: bare.id, status: "published" }, adminCtx())
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BusinessRuleError);
    expect((error as Error).message).toBe("published product requires a visible variant");
    s.repos.variants.seed({ productId: bare.id, sku: "KOSONG-1-A", visibility: "hidden" });
    await expect(
      s.updateProduct.execute({ id: bare.id, status: "published" }, adminCtx()),
    ).rejects.toBeInstanceOf(BusinessRuleError);
    s.repos.variants.seed({ productId: bare.id, sku: "KOSONG-1-B", visibility: "visible" });
    expect(
      (await s.updateProduct.execute({ id: bare.id, status: "published" }, adminCtx())).product
        .status,
    ).toBe("published");
  });

  it("menolak berat, dimensi, dan ambang stok yang tidak valid", async () => {
    const s = setupCatalog();
    const product = await created(s);
    await expect(
      s.updateProduct.execute({ id: product.id, weightGrams: -1 }, adminCtx()),
    ).rejects.toThrow("invalid weight");
    await expect(
      s.updateProduct.execute({ id: product.id, heightCm: 0 }, adminCtx()),
    ).rejects.toThrow("invalid dimension");
    await expect(
      s.updateProduct.execute({ id: product.id, minStockAlert: -1 }, adminCtx()),
    ).rejects.toThrow("invalid min stock alert");
  });
});

describe("DeleteProductUseCase", () => {
  it("men-soft delete produk dan semua variannya dengan actor, tanpa menyentuh ledger", async () => {
    const s = setupCatalog();
    const { product } = await s.createProduct.execute(productInput(s), adminCtx("a-1"));
    expect(await s.deleteProduct.execute({ id: product.id }, adminCtx("a-9"))).toEqual({
      id: product.id,
    });
    expect(s.store.products[0]?.deletedBy).toBe("admin:a-9");
    expect(s.store.variants.every((v) => v.deletedBy === "admin:a-9")).toBe(true);
    expect(s.store.movements).toHaveLength(1);
  });

  it("menolak produk yang tidak ada", async () => {
    const s = setupCatalog();
    await expect(s.deleteProduct.execute({ id: "nope" }, adminCtx())).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});

describe("GetProductUseCase dan ListProductsUseCase", () => {
  it("get mengembalikan detail dengan stok dan melempar NotFoundError", async () => {
    const s = setupCatalog();
    const { product } = await s.createProduct.execute(productInput(s), adminCtx());
    const detail = await s.getProduct.execute({ id: product.id });
    expect(detail.variants.map((v) => v.stock)).toEqual([5, 0]);
    expect(detail.images).toEqual([]);
    const error = await s.getProduct.execute({ id: "nope" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundError);
    expect((error as Error).message).toBe("product not found");
  });

  it("list menghitung agregat varian dan stok serta memfilter", async () => {
    const s = setupCatalog();
    await s.createProduct.execute(productInput(s), adminCtx());
    const meja = s.repos.categories.seed({ name: "Meja", slug: "meja" });
    await s.createProduct.execute(
      productInput(s, {
        categoryId: meja.id,
        name: "Meja Beta",
        baseSku: "MEJA-001",
        status: "draft",
        variants: [
          { sku: "MEJA-001-OAK", price: 2_250_000, visibility: "visible", initialStock: 3 },
        ],
      }),
      adminCtx(),
    );
    const all = await s.listProducts.execute({ page: 1, limit: 10 });
    expect(all.total).toBe(2);
    const sofa = all.items.find((i) => i.baseSku === "SOFA-001");
    expect(sofa).toMatchObject({
      variantCount: 2,
      totalStock: 5,
      minPrice: 4_500_000,
      maxPrice: 4_500_000,
      thumbnailUrl: null,
      category: { name: "Sofa" },
    });

    expect(
      (await s.listProducts.execute({ page: 1, limit: 10, status: "draft" })).items.map(
        (i) => i.baseSku,
      ),
    ).toEqual(["MEJA-001"]);
    expect(
      (await s.listProducts.execute({ page: 1, limit: 10, categoryId: s.sofa.id })).items.map(
        (i) => i.baseSku,
      ),
    ).toEqual(["SOFA-001"]);
    expect(
      (await s.listProducts.execute({ page: 1, limit: 10, search: "meja" })).items,
    ).toHaveLength(1);
    expect(
      (await s.listProducts.execute({ page: 1, limit: 10, search: "sofa-001" })).items,
    ).toHaveLength(1);
    expect((await s.listProducts.execute({ page: 2, limit: 1 })).items).toHaveLength(1);
  });

  it("list membentuk thumbnailUrl dari object key lewat FileStorage.publicUrl dan melewatkan produk terhapus", async () => {
    const s = setupCatalog();
    const { product } = await s.createProduct.execute(productInput(s), adminCtx());
    const at = new Date();
    s.store.images.push({
      id: "img-1",
      productId: product.id,
      variantId: null,
      objectKey: "products/x/a.png",
      mimeType: "image/png",
      sizeBytes: 10,
      altText: null,
      sortOrder: 0,
      createdAt: at,
      createdBy: "system",
      updatedAt: at,
      updatedBy: "system",
      deletedBy: null,
    });
    const [item] = (await s.listProducts.execute({ page: 1, limit: 10 })).items;
    expect(item?.thumbnailUrl).toBe("http://storage.test/products/x/a.png");
    await s.deleteProduct.execute({ id: product.id }, adminCtx());
    expect((await s.listProducts.execute({ page: 1, limit: 10 })).total).toBe(0);
  });
});

import { describe, expect, it } from "bun:test";
import {
  type CatalogSetup,
  productInput,
  setupCatalog,
} from "../../../tests/helpers/catalog-setup";
import { adminCtx } from "../../../tests/helpers/contexts";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";

async function published(s: CatalogSetup) {
  const detail = await s.createProduct.execute(productInput(s), adminCtx("a-1"));
  const [blk, wht] = detail.variants;
  if (!blk || !wht) throw new Error("varian contoh tidak terbentuk");
  return { product: detail.product, blk, wht };
}

describe("CreateVariantUseCase", () => {
  it("menambah varian dengan stok awal ke ledger dan actor", async () => {
    const s = setupCatalog();
    const { product } = await published(s);
    const variant = await s.createVariant.execute(
      {
        productId: product.id,
        sku: "sofa-001-grey",
        price: 4_000_000,
        visibility: "visible",
        initialStock: 4,
      },
      adminCtx("a-2"),
    );
    expect(variant).toMatchObject({
      sku: "SOFA-001-GREY",
      stock: 4,
      sortOrder: 2,
      createdBy: "admin:a-2",
      color: null,
    });
    expect(s.store.movements.at(-1)).toMatchObject({
      variantId: variant.id,
      quantity: 4,
      reason: "initial",
      createdBy: "admin:a-2",
    });
  });

  it("tanpa stok awal tidak membuat baris ledger", async () => {
    const s = setupCatalog();
    const { product } = await published(s);
    const before = s.store.movements.length;
    await s.createVariant.execute(
      { productId: product.id, sku: "SOFA-001-X", price: 1000, visibility: "hidden" },
      adminCtx(),
    );
    expect(s.store.movements).toHaveLength(before);
  });

  it("menolak produk yang tidak ada, SKU dengan awalan salah, SKU duplikat, warna tidak ada, harga salah", async () => {
    const s = setupCatalog();
    const { product } = await published(s);
    const base = { productId: product.id, price: 1000, visibility: "visible" as const };
    await expect(
      s.createVariant.execute({ ...base, productId: "nope", sku: "SOFA-001-A" }, adminCtx()),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      s.createVariant.execute({ ...base, sku: "MEJA-001-A" }, adminCtx()),
    ).rejects.toThrow("variant sku must start with SOFA-001-");
    const dup = await s.createVariant
      .execute({ ...base, sku: "sofa-001-blk" }, adminCtx())
      .catch((e: unknown) => e);
    expect(dup).toBeInstanceOf(ConflictError);
    expect((dup as Error).message).toBe("sku already exists");
    await expect(
      s.createVariant.execute({ ...base, sku: "SOFA-001-A", colorId: "nope" }, adminCtx()),
    ).rejects.toThrow("color not found");
    await expect(
      s.createVariant.execute({ ...base, sku: "SOFA-001-A", price: 0 }, adminCtx()),
    ).rejects.toThrow("invalid price");
    await expect(
      s.createVariant.execute({ ...base, sku: "SOFA-001-A", discountPercent: 100 }, adminCtx()),
    ).rejects.toThrow("invalid discount percent");
    await expect(
      s.createVariant.execute({ ...base, sku: "SOFA-001-A", initialStock: -3 }, adminCtx()),
    ).rejects.toThrow("invalid quantity");
  });

  it("menolak varian ke-51", async () => {
    const s = setupCatalog();
    const bare = s.repos.products.seed({
      categoryId: s.sofa.id,
      name: "Banyak",
      baseSku: "BANYAK",
    });
    for (let i = 0; i < 50; i++) s.repos.variants.seed({ productId: bare.id, sku: `BANYAK-${i}` });
    await expect(
      s.createVariant.execute(
        { productId: bare.id, sku: "BANYAK-X", price: 1000, visibility: "visible" },
        adminCtx(),
      ),
    ).rejects.toBeInstanceOf(BusinessRuleError);
  });
});

describe("UpdateVariantUseCase", () => {
  it("mengubah harga, harga coret, warna, visibilitas, dan urutan dengan actor; SKU tetap", async () => {
    const s = setupCatalog();
    const { wht } = await published(s);
    const updated = await s.updateVariant.execute(
      {
        id: wht.id,
        price: 4_000_000,
        discountPercent: 17,
        capitalPrice: 2_000_000,
        marketplacePrice: 4_300_000,
        colorId: s.black.id,
        visibility: "hidden",
        sortOrder: 9,
      },
      adminCtx("a-2"),
    );
    expect(updated).toMatchObject({
      sku: "SOFA-001-WHT",
      price: 4_000_000,
      compareAtPrice: 4_819_277,
      discountPercent: 17,
      capitalPrice: 2_000_000,
      marketplacePrice: 4_300_000,
      visibility: "hidden",
      sortOrder: 9,
      color: { name: "Hitam" },
      updatedBy: "admin:a-2",
      createdBy: "admin:a-1",
      stock: 0,
    });
  });

  it("mengosongkan harga coret dan warna dengan null", async () => {
    const s = setupCatalog();
    const { blk } = await published(s);
    const updated = await s.updateVariant.execute(
      { id: blk.id, discountPercent: null, colorId: null },
      adminCtx(),
    );
    expect(updated).toMatchObject({ compareAtPrice: null, color: null, stock: 5 });
  });

  it("menolak varian tidak ada, warna tidak ada, dan harga/harga coret yang tidak konsisten", async () => {
    const s = setupCatalog();
    const { blk } = await published(s);
    await expect(
      s.updateVariant.execute({ id: "nope", price: 1000 }, adminCtx()),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      s.updateVariant.execute({ id: blk.id, colorId: "nope" }, adminCtx()),
    ).rejects.toThrow("color not found");
    await expect(s.updateVariant.execute({ id: blk.id, price: -1 }, adminCtx())).rejects.toThrow(
      "invalid price",
    );
    await expect(
      s.updateVariant.execute({ id: blk.id, discountPercent: 150 }, adminCtx()),
    ).rejects.toThrow("invalid discount percent");
    await expect(
      s.updateVariant.execute({ id: blk.id, capitalPrice: -1 }, adminCtx()),
    ).rejects.toThrow("invalid capital price");
    // Harga naik: harga coret ikut dihitung ulang dari diskon 10% yang ada.
    expect(
      (await s.updateVariant.execute({ id: blk.id, price: 5_000_000 }, adminCtx())).compareAtPrice,
    ).toBe(5_555_556);
  });

  it("menyembunyikan varian visible terakhir dari produk published ditolak", async () => {
    const s = setupCatalog();
    const { blk, wht } = await published(s);
    await s.updateVariant.execute({ id: wht.id, visibility: "hidden" }, adminCtx());
    const error = await s.updateVariant
      .execute({ id: blk.id, visibility: "hidden" }, adminCtx())
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BusinessRuleError);
    expect((error as Error).message).toBe("published product requires a visible variant");
    expect(s.store.variants.find((v) => v.id === blk.id)?.visibility).toBe("visible");
  });

  it("produk draft boleh menyembunyikan semua varian", async () => {
    const s = setupCatalog();
    const detail = await s.createProduct.execute(productInput(s, { status: "draft" }), adminCtx());
    for (const variant of detail.variants) {
      await expect(
        s.updateVariant.execute({ id: variant.id, visibility: "hidden" }, adminCtx()),
      ).resolves.toBeDefined();
    }
  });
});

describe("DeleteVariantUseCase", () => {
  it("men-soft delete varian dengan actor", async () => {
    const s = setupCatalog();
    const { wht } = await published(s);
    expect(await s.deleteVariant.execute({ id: wht.id }, adminCtx("a-9"))).toEqual({ id: wht.id });
    expect(s.store.variants.find((v) => v.id === wht.id)?.deletedBy).toBe("admin:a-9");
  });

  it("menolak varian tidak ada, varian aktif terakhir, dan varian visible terakhir dari produk published", async () => {
    const s = setupCatalog();
    await expect(s.deleteVariant.execute({ id: "nope" }, adminCtx())).rejects.toBeInstanceOf(
      NotFoundError,
    );

    const { blk, wht } = await published(s);
    await s.updateVariant.execute({ id: wht.id, visibility: "hidden" }, adminCtx());
    const lastVisible = await s.deleteVariant
      .execute({ id: blk.id }, adminCtx())
      .catch((e: unknown) => e);
    expect((lastVisible as Error).message).toBe("published product requires a visible variant");

    await s.deleteVariant.execute({ id: wht.id }, adminCtx());
    const last = await s.deleteVariant.execute({ id: blk.id }, adminCtx()).catch((e: unknown) => e);
    expect(last).toBeInstanceOf(BusinessRuleError);
    expect((last as Error).message).toBe("product must have at least one variant");
  });
});

describe("AdjustStockUseCase", () => {
  it("menambah dan mengurangi stok, mencatat reason adjustment, note, dan actor", async () => {
    const s = setupCatalog();
    const { blk } = await published(s);
    expect(
      await s.adjustStock.execute(
        { variantId: blk.id, quantity: -2, note: " Rusak di gudang " },
        adminCtx("a-3"),
      ),
    ).toEqual({ variantId: blk.id, stock: 3 });
    expect(
      await s.adjustStock.execute(
        { variantId: blk.id, quantity: 10, note: "Barang masuk" },
        adminCtx(),
      ),
    ).toEqual({ variantId: blk.id, stock: 13 });
    expect(s.store.movements.at(-2)).toMatchObject({
      quantity: -2,
      reason: "adjustment",
      note: "Rusak di gudang",
      createdBy: "admin:a-3",
    });
  });

  it("mengunci varian sebelum membaca saldo", async () => {
    const s = setupCatalog();
    const { blk } = await published(s);
    await s.adjustStock.execute({ variantId: blk.id, quantity: 1, note: "tambah" }, adminCtx());
    expect(s.repos.variants.lockCalls).toEqual([[blk.id]]);
  });

  it("menolak stok yang menjadi negatif dan tidak menulis ledger", async () => {
    const s = setupCatalog();
    const { blk } = await published(s);
    const before = s.store.movements.length;
    const error = await s.adjustStock
      .execute({ variantId: blk.id, quantity: -6, note: "terlalu banyak" }, adminCtx())
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BusinessRuleError);
    expect((error as Error).message).toBe("insufficient stock for SOFA-001-BLK");
    expect(s.store.movements).toHaveLength(before);
    await expect(
      s.adjustStock.execute({ variantId: blk.id, quantity: -5, note: "habis semua" }, adminCtx()),
    ).resolves.toEqual({ variantId: blk.id, stock: 0 });
  });

  it("menolak jumlah dan catatan yang tidak valid, serta varian yang tidak ada", async () => {
    const s = setupCatalog();
    const { blk } = await published(s);
    for (const quantity of [0, 1.5, 100_001]) {
      await expect(
        s.adjustStock.execute({ variantId: blk.id, quantity, note: "catatan" }, adminCtx()),
      ).rejects.toThrow("invalid quantity");
    }
    for (const note of ["", "ab", "  a ", "x".repeat(501)]) {
      await expect(
        s.adjustStock.execute({ variantId: blk.id, quantity: 1, note }, adminCtx()),
      ).rejects.toThrow("invalid note");
    }
    await expect(
      s.adjustStock.execute({ variantId: "nope", quantity: 1, note: "catatan" }, adminCtx()),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("ListStockMovementsUseCase", () => {
  it("mengembalikan riwayat kronologis dengan balanceAfter kumulatif", async () => {
    const s = setupCatalog();
    const { blk } = await published(s);
    await s.adjustStock.execute(
      { variantId: blk.id, quantity: -2, note: "keluar dua" },
      adminCtx(),
    );
    const result = await s.listMovements.execute({ variantId: blk.id, page: 1, limit: 10 });
    expect(result.items.map((m) => [m.reason, m.quantity, m.balanceAfter])).toEqual([
      ["initial", 5, 5],
      ["adjustment", -2, 3],
    ]);
    expect(result.total).toBe(2);
    const page2 = await s.listMovements.execute({ variantId: blk.id, page: 2, limit: 1 });
    expect(page2.items.map((m) => m.balanceAfter)).toEqual([3]);
  });

  it("menolak varian yang tidak ada", async () => {
    const s = setupCatalog();
    const error = await s.listMovements
      .execute({ variantId: "nope", page: 1, limit: 10 })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundError);
    expect((error as Error).message).toBe("variant not found");
  });
});

describe("StockRepository (kontrak ledger)", () => {
  it("tidak punya method update atau delete", () => {
    const s = setupCatalog();
    expect("update" in s.repos.stock).toBe(false);
    expect("delete" in s.repos.stock).toBe(false);
    expect("softDelete" in s.repos.stock).toBe(false);
  });
});

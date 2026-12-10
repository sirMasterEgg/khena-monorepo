import { describe, expect, it } from "bun:test";
import { createTestContainer } from "../../../tests/helpers/test-container";
import { NotFoundError } from "../../domain/shared/errors";
import type { ActionContext } from "../shared/action-context";

const userCtx = (id: string): ActionContext => ({
  actor: { kind: "user", id },
  requestId: "req-12345678",
});

function setup() {
  const container = createTestContainer();
  const { categories, products, variants, stock } = container.fakes.access;
  const category = categories.seed({ name: "Kursi", slug: "kursi" });
  const gamma = products.seed({
    categoryId: category.id,
    name: "Kursi Gamma",
    baseSku: "KURSI-001",
    status: "published",
  });
  const gammaVariant = variants.seed({ productId: gamma.id, sku: "KURSI-001-BLK", price: 750_000 });
  stock.seed(gammaVariant.id, 20);
  const beta = products.seed({
    categoryId: category.id,
    name: "Kursi Beta",
    baseSku: "KURSI-002",
    status: "published",
  });
  const betaVariant = variants.seed({ productId: beta.id, sku: "KURSI-002-BLK", price: 900_000 });
  stock.seed(betaVariant.id, 5);
  const draft = products.seed({
    categoryId: category.id,
    name: "Kursi Draft",
    baseSku: "KURSI-009",
    status: "draft",
  });
  variants.seed({ productId: draft.id, sku: "KURSI-009-BLK", price: 100_000 });
  return {
    wishlist: container.useCases.wishlist,
    rows: container.fakes.access.wishlists.rows,
    catalogStore: container.fakes.access.catalogStore,
    gamma,
    beta,
  };
}

describe("wishlist.item.add", () => {
  it("menyimpan produk dengan actor user dan SKU tidak peka huruf besar/kecil", async () => {
    const s = setup();
    const result = await s.wishlist.add.execute({ userId: "u1", sku: "kursi-001" }, userCtx("u1"));
    expect(result).toEqual({ sku: "KURSI-001", created: true });
    expect(s.rows).toHaveLength(1);
    expect(s.rows[0]).toMatchObject({ userId: "u1", productId: s.gamma.id, createdBy: "user:u1" });
  });

  it("idempoten: menambah dua kali tidak membuat baris kedua dan created=false", async () => {
    const s = setup();
    await s.wishlist.add.execute({ userId: "u1", sku: "KURSI-001" }, userCtx("u1"));
    const again = await s.wishlist.add.execute({ userId: "u1", sku: "KURSI-001" }, userCtx("u1"));
    expect(again.created).toBe(false);
    expect(s.rows).toHaveLength(1);
  });

  it("produk yang sama boleh disimpan user berbeda", async () => {
    const s = setup();
    await s.wishlist.add.execute({ userId: "u1", sku: "KURSI-001" }, userCtx("u1"));
    const other = await s.wishlist.add.execute({ userId: "u2", sku: "KURSI-001" }, userCtx("u2"));
    expect(other.created).toBe(true);
    expect(s.rows).toHaveLength(2);
  });

  it("SKU tidak ada atau produk draft → NotFoundError", async () => {
    const s = setup();
    await expect(
      s.wishlist.add.execute({ userId: "u1", sku: "TIDAK-ADA" }, userCtx("u1")),
    ).rejects.toThrow(NotFoundError);
    await expect(
      s.wishlist.add.execute({ userId: "u1", sku: "KURSI-009" }, userCtx("u1")),
    ).rejects.toThrow(NotFoundError);
    expect(s.rows).toHaveLength(0);
  });
});

describe("wishlist.item.list", () => {
  it("terbaru dulu, berisi ringkasan produk, dan hanya milik user itu", async () => {
    const s = setup();
    await s.wishlist.add.execute({ userId: "u1", sku: "KURSI-001" }, userCtx("u1"));
    await s.wishlist.add.execute({ userId: "u1", sku: "KURSI-002" }, userCtx("u1"));
    await s.wishlist.add.execute({ userId: "u2", sku: "KURSI-001" }, userCtx("u2"));
    const result = await s.wishlist.list.execute({ userId: "u1", page: 1, limit: 20 });
    expect(result.total).toBe(2);
    expect(result.items.map((i) => i.product.sku)).toEqual(["KURSI-002", "KURSI-001"]);
    expect(result.items[1]?.product).toMatchObject({
      name: "Kursi Gamma",
      price: 750_000,
      priceAfterDiscount: 750_000,
      stock: 20,
      inStock: true,
    });
  });

  it("paginasi memakai page dan limit", async () => {
    const s = setup();
    await s.wishlist.add.execute({ userId: "u1", sku: "KURSI-001" }, userCtx("u1"));
    await s.wishlist.add.execute({ userId: "u1", sku: "KURSI-002" }, userCtx("u1"));
    const second = await s.wishlist.list.execute({ userId: "u1", page: 2, limit: 1 });
    expect(second).toMatchObject({ total: 2, page: 2, limit: 1 });
    expect(second.items.map((i) => i.product.sku)).toEqual(["KURSI-001"]);
  });

  it("produk yang kemudian di-unpublish tidak ditampilkan", async () => {
    const s = setup();
    await s.wishlist.add.execute({ userId: "u1", sku: "KURSI-001" }, userCtx("u1"));
    await s.wishlist.add.execute({ userId: "u1", sku: "KURSI-002" }, userCtx("u1"));
    const stored = s.catalogStore.products.find((p) => p.id === s.gamma.id);
    if (!stored) throw new Error("product missing");
    stored.status = "draft";
    const result = await s.wishlist.list.execute({ userId: "u1", page: 1, limit: 20 });
    expect(result.items.map((i) => i.product.sku)).toEqual(["KURSI-002"]);
    // Total ikut mengecualikan produk yang tidak tayang.
    expect(result.total).toBe(1);
  });

  it("paginasi dihitung setelah produk tidak tayang dibuang (halaman tidak bolong)", async () => {
    const s = setup();
    await s.wishlist.add.execute({ userId: "u1", sku: "KURSI-001" }, userCtx("u1"));
    await s.wishlist.add.execute({ userId: "u1", sku: "KURSI-002" }, userCtx("u1"));
    const newest = s.catalogStore.products.find((p) => p.baseSku === "KURSI-002");
    if (!newest) throw new Error("product missing");
    newest.status = "draft";
    const first = await s.wishlist.list.execute({ userId: "u1", page: 1, limit: 1 });
    expect(first.total).toBe(1);
    expect(first.items.map((i) => i.product.sku)).toEqual(["KURSI-001"]);
    const second = await s.wishlist.list.execute({ userId: "u1", page: 2, limit: 1 });
    expect(second.items).toEqual([]);
  });
});

describe("wishlist.item.remove", () => {
  it("soft delete atas nama user, lalu bisa disimpan lagi sebagai baris baru", async () => {
    const s = setup();
    await s.wishlist.add.execute({ userId: "u1", sku: "KURSI-001" }, userCtx("u1"));
    await s.wishlist.remove.execute({ userId: "u1", sku: "kursi-001" }, userCtx("u1"));
    expect(s.rows[0]?.deletedBy).toBe("user:u1");
    const list = await s.wishlist.list.execute({ userId: "u1", page: 1, limit: 20 });
    expect(list.total).toBe(0);
    const again = await s.wishlist.add.execute({ userId: "u1", sku: "KURSI-001" }, userCtx("u1"));
    expect(again.created).toBe(true);
    expect(s.rows).toHaveLength(2);
  });

  it("menghapus yang tidak ada, atau milik user lain → NotFoundError", async () => {
    const s = setup();
    await s.wishlist.add.execute({ userId: "u1", sku: "KURSI-001" }, userCtx("u1"));
    await expect(
      s.wishlist.remove.execute({ userId: "u2", sku: "KURSI-001" }, userCtx("u2")),
    ).rejects.toThrow(NotFoundError);
    await expect(
      s.wishlist.remove.execute({ userId: "u1", sku: "TIDAK-ADA" }, userCtx("u1")),
    ).rejects.toThrow(NotFoundError);
    expect(s.rows[0]?.deletedBy).toBeNull();
  });
});

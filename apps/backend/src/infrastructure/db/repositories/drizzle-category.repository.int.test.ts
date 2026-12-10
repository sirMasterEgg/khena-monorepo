import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createIntegrationContext, unique } from "../../../../tests/helpers/int-context";
import { createRoomTypeFixture } from "../../../../tests/helpers/int-fixtures";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());

let roomTypeId = "";
beforeAll(async () => {
  roomTypeId = (await createRoomTypeFixture(ctx)).id;
});

const newCategory = (slug: string) => ({
  id: Bun.randomUUIDv7(),
  roomTypeId,
  name: `Kategori ${slug}`,
  slug,
  status: "published" as const,
  sortOrder: 0,
});

describe("DrizzleCategoryRepository (DB)", () => {
  it("slug kategori yang di-soft delete boleh dipakai lagi (partial unique)", async () => {
    const slug = `int-${unique()}`;
    const first = await ctx.repos.categories.create(newCategory(slug), ctx.actor);
    await ctx.repos.categories.softDelete(first.id, ctx.actor);
    const second = await ctx.repos.categories.create(newCategory(slug), ctx.actor);
    expect(second.id).not.toBe(first.id);
    expect((await ctx.repos.categories.findBySlug(slug))?.id).toBe(second.id);
  });

  it("slug yang masih aktif tidak boleh dobel (unique violation 23505)", async () => {
    const slug = `int-${unique()}`;
    await ctx.repos.categories.create(newCategory(slug), ctx.actor);
    const error = await ctx.repos.categories
      .create(newCategory(slug), ctx.actor)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    const code =
      (error as { code?: string; cause?: { code?: string } }).code ??
      (error as { cause?: { code?: string } }).cause?.code;
    expect(code).toBe("23505");
  });

  it("list dan findById tidak mengembalikan baris yang sudah di-soft delete", async () => {
    const slug = `int-${unique()}`;
    const category = await ctx.repos.categories.create(newCategory(slug), ctx.actor);
    expect((await ctx.repos.categories.list({ page: 1, limit: 10, search: slug })).total).toBe(1);
    await ctx.repos.categories.softDelete(category.id, ctx.actor);
    expect((await ctx.repos.categories.list({ page: 1, limit: 10, search: slug })).total).toBe(0);
    expect(await ctx.repos.categories.findById(category.id)).toBeNull();
  });

  it("kolom audit terisi dari actor, dan pencarian '%' tidak dianggap wildcard", async () => {
    const slug = `int-${unique()}`;
    const category = await ctx.repos.categories.create(newCategory(slug), ctx.actor);
    expect(category.createdBy).toBe("system");
    expect(category.updatedBy).toBe("system");
    expect(
      (await ctx.repos.categories.list({ page: 1, limit: 10, search: "%" })).items.some(
        (c) => c.id === category.id,
      ),
    ).toBe(false);
  });

  it("productCount dan countActiveProducts hanya menghitung produk aktif", async () => {
    const category = await ctx.repos.categories.create(newCategory(`int-${unique()}`), ctx.actor);
    const base = unique().toUpperCase();
    const product = await ctx.repos.products.create(
      {
        id: Bun.randomUUIDv7(),
        categoryId: category.id,
        name: `Produk ${base}`,
        slug: `produk-${base.toLowerCase()}`,
        baseSku: `P-${base}`,
        description: "x",
        materials: null,
        status: "draft",
        weightGrams: 1000,
        lengthCm: null,
        widthCm: null,
        heightCm: null,
        minStockAlert: 0,
      },
      ctx.actor,
    );
    expect((await ctx.repos.categories.findById(category.id))?.productCount).toBe(1);
    expect(await ctx.repos.categories.countActiveProducts(category.id)).toBe(1);
    await ctx.repos.products.softDelete(product.id, ctx.actor);
    expect(await ctx.repos.categories.countActiveProducts(category.id)).toBe(0);
    expect((await ctx.repos.categories.findById(category.id))?.productCount).toBe(0);
  });
});

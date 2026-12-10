import { describe, expect, it } from "bun:test";
import { InMemoryPublicCatalogQuery } from "../../../tests/fakes/in-memory-public-catalog.query";
import { createFakeAccess } from "../../../tests/helpers/fake-access";
import { fakeProduct } from "../../../tests/helpers/seed-catalog";
import { CountPublicCategoryProductsUseCase } from "./count-public-category-products.use-case";

const at = new Date("2026-01-01T00:00:00.000Z");

function setup() {
  const access = createFakeAccess();
  const useCase = new CountPublicCategoryProductsUseCase({
    catalog: new InMemoryPublicCatalogQuery(access.catalogStore, access.mediaStore),
  });
  const addVariant = (productId: string, visibility: "visible" | "hidden" = "visible") =>
    access.catalogStore.variants.push({
      id: crypto.randomUUID(),
      productId,
      sku: `V-${crypto.randomUUID().slice(0, 6)}`,
      colorId: null,
      price: 1000,
      compareAtPrice: null,
      visibility,
      sortOrder: 0,
      createdAt: at,
      createdBy: "system",
      updatedAt: at,
      updatedBy: "system",
      deletedBy: null,
    });
  return { access, useCase, addVariant };
}

describe("CountPublicCategoryProductsUseCase", () => {
  it("menghitung hanya produk layak tayang per kategori published; kategori kosong bernilai 0", async () => {
    const { access, useCase, addVariant } = setup();
    const sofa = access.categories.seed({ name: "Sofa", slug: "sofa" });
    access.categories.seed({ name: "Meja", slug: "meja" });
    access.categories.seed({ name: "Lemari", slug: "lemari", status: "draft" });

    const live = fakeProduct({ categoryId: sofa.id });
    const draft = fakeProduct({ categoryId: sofa.id, status: "draft" });
    const removed = fakeProduct({ categoryId: sofa.id, deletedBy: "admin:x" });
    const noVisibleVariant = fakeProduct({ categoryId: sofa.id });
    access.catalogStore.products.push(live, draft, removed, noVisibleVariant);
    addVariant(live.id);
    addVariant(draft.id);
    addVariant(removed.id);
    addVariant(noVisibleVariant.id, "hidden");

    const result = await useCase.execute();

    expect(result.items).toEqual([
      { slug: "meja", count: 0 },
      { slug: "sofa", count: 1 },
    ]);
    expect(result.total).toBe(2);
    expect(result.page).toBe(1);
    expect(result.limit).toBe(2);
  });

  it("tanpa kategori: daftar kosong dengan limit minimal 1 supaya meta valid", async () => {
    const { useCase } = setup();
    const result = await useCase.execute();
    expect(result).toEqual({ items: [], total: 0, page: 1, limit: 1 });
  });
});

import { describe, expect, it } from "bun:test";
import { adminCtx } from "../../../tests/helpers/contexts";
import { createFakeAccess } from "../../../tests/helpers/fake-access";
import { fakeProduct } from "../../../tests/helpers/seed-catalog";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";
import {
  CollectionStatsUseCase,
  CreateCollectionUseCase,
  DeleteCollectionUseCase,
  GetCollectionUseCase,
  ListCollectionsUseCase,
  UpdateCollectionUseCase,
} from "./collection-use-cases";

function setup() {
  const access = createFakeAccess();
  let counter = 0;
  const ids = { next: () => `id-${++counter}` };
  const deps = { collections: access.collections, media: access.media, uow: access.uow, ids };
  const store = access.catalogStore;
  const room = store.defaultRoomType();
  const at = new Date("2026-01-01T00:00:00.000Z");
  store.categories.push({
    id: "cat-1",
    roomTypeId: room.id,
    name: "Sofa",
    slug: "sofa",
    status: "published",
    sortOrder: 0,
    createdAt: at,
    createdBy: "system",
    updatedAt: at,
    updatedBy: "system",
    deletedBy: null,
  });
  const variant = (sku: string, productName: string) => {
    const product = fakeProduct({ categoryId: "cat-1", name: productName });
    store.products.push(product);
    const row = {
      id: `v-${sku}`,
      productId: product.id,
      sku,
      colorId: null,
      price: 1000,
      compareAtPrice: null,
      visibility: "visible" as const,
      sortOrder: 0,
      createdAt: at,
      createdBy: "system",
      updatedAt: at,
      updatedBy: "system",
      deletedBy: null as string | null,
    };
    store.variants.push(row);
    return { row, product };
  };
  return {
    access,
    variant,
    create: new CreateCollectionUseCase(deps),
    update: new UpdateCollectionUseCase(deps),
    remove: new DeleteCollectionUseCase({ collections: access.collections }),
    get: new GetCollectionUseCase(deps),
    list: new ListCollectionsUseCase(deps),
    stats: new CollectionStatsUseCase({ collections: access.collections }),
  };
}

describe("collection", () => {
  it("membuat collection dengan slug otomatis dan item terurut sesuai variantIds", async () => {
    const { create, variant } = setup();
    const a = variant("A-1", "Sofa A");
    const b = variant("B-1", "Sofa B");
    const created = await create.execute(
      { name: "Signature", status: "published", variantIds: [b.row.id, a.row.id] },
      adminCtx("a-1"),
    );
    expect(created).toMatchObject({ slug: "signature", totalProducts: 2, createdBy: "admin:a-1" });
    expect(created.items.map((i) => i.sku)).toEqual(["B-1", "A-1"]);
    expect(created.items[0]).toMatchObject({ productName: "Sofa B", sortOrder: 0 });
  });

  it("menolak slug dobel, varian tidak ada, varian dobel, dan media bukan gambar ready", async () => {
    const { create, variant } = setup();
    const a = variant("A-1", "Sofa A");
    await create.execute({ name: "Satu", status: "draft" }, adminCtx());
    await expect(
      create.execute({ name: "Satu", status: "draft" }, adminCtx()),
    ).rejects.toBeInstanceOf(ConflictError);
    await expect(
      create.execute({ name: "Dua", status: "draft", variantIds: ["nope"] }, adminCtx()),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      create.execute(
        { name: "Tiga", status: "draft", variantIds: [a.row.id, a.row.id] },
        adminCtx(),
      ),
    ).rejects.toBeInstanceOf(BusinessRuleError);
    await expect(
      create.execute({ name: "Empat", status: "draft", coverMediaId: "none" }, adminCtx()),
    ).rejects.toMatchObject({ message: "media must be a ready image" });
  });

  it("PATCH mengganti item: hapus yang tidak ada, tambah yang baru, urutan diperbarui", async () => {
    const { create, update, variant, access } = setup();
    const a = variant("A-1", "A");
    const b = variant("B-1", "B");
    const c = variant("C-1", "C");
    const created = await create.execute(
      { name: "Koleksi", status: "draft", variantIds: [a.row.id, b.row.id] },
      adminCtx(),
    );
    const updated = await update.execute(
      { id: created.id, variantIds: [c.row.id, a.row.id], status: "published" },
      adminCtx("a-2"),
    );
    expect(updated.status).toBe("published");
    expect(updated.items.map((i) => [i.sku, i.sortOrder])).toEqual([
      ["C-1", 0],
      ["A-1", 1],
    ]);
    expect(
      access.catalogStore.collectionItems
        .filter((i) => i.deletedBy !== null)
        .map((i) => i.variantId),
    ).toEqual([b.row.id]);
    // tanpa variantIds, item tidak berubah
    const renamed = await update.execute({ id: created.id, name: "Koleksi Baru" }, adminCtx());
    expect(renamed.items).toHaveLength(2);
  });

  it("varian yang di-soft delete tidak tampil di detail dan tidak dihitung", async () => {
    const { create, get, variant, access, stats } = setup();
    const a = variant("A-1", "A");
    const b = variant("B-1", "B");
    const created = await create.execute(
      { name: "Koleksi", status: "published", variantIds: [a.row.id, b.row.id] },
      adminCtx(),
    );
    a.row.deletedBy = "admin:x";
    const detail = await get.execute({ id: created.id });
    expect(detail.items.map((i) => i.sku)).toEqual(["B-1"]);
    expect(detail.totalProducts).toBe(1);
    expect(await stats.execute()).toEqual({
      totalCollections: 1,
      published: 1,
      draft: 0,
      totalProductsInCollections: 1,
    });
    expect(access.catalogStore.collectionItems).toHaveLength(2);
  });

  it("list: filter status, cari, urut; hapus mem-soft delete collection dan itemnya", async () => {
    const { create, list, remove, get, access } = setup();
    await create.execute({ name: "Beta", status: "draft" }, adminCtx());
    const alpha = await create.execute({ name: "Alpha", status: "published" }, adminCtx());
    const page = await list.execute({ page: 1, limit: 10, sort: "name", order: "asc" });
    expect(page.items.map((c) => c.name)).toEqual(["Alpha", "Beta"]);
    expect(
      (await list.execute({ page: 1, limit: 10, status: "draft" })).items.map((c) => c.name),
    ).toEqual(["Beta"]);
    expect((await list.execute({ page: 1, limit: 10, search: "alp" })).total).toBe(1);

    expect(await remove.execute({ id: alpha.id }, adminCtx())).toEqual({ id: alpha.id });
    await expect(get.execute({ id: alpha.id })).rejects.toBeInstanceOf(NotFoundError);
    expect(access.catalogStore.collections.find((c) => c.id === alpha.id)?.deletedBy).toBe(
      "admin:admin-1",
    );
  });
});

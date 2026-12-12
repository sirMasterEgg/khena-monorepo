import { describe, expect, it } from "bun:test";
import { FakeStorefrontCache } from "../../../tests/fakes/fake-storefront-cache";
import { adminCtx } from "../../../tests/helpers/contexts";
import { createFakeAccess } from "../../../tests/helpers/fake-access";
import { NotFoundError } from "../../domain/shared/errors";
import {
  CreateCollectionUseCase,
  DeleteCollectionUseCase,
  UpdateCollectionUseCase,
} from "../collection/collection-use-cases";
import type { UpdateOrderStatusInput } from "../order/update-order-status.use-case";
import type { UseCase } from "../shared/use-case";
import { revalidateStorefrontAfterWrites, type StorefrontWrites } from "./revalidate-after-writes";

const PRODUCT_TAGS = ["products", "products:detail", "collections"];
const TAXONOMY_TAGS = ["categories", "navigation", "products"];
const COLLECTION_TAGS = ["collections", "navigation", "products"];

function stub<I = never, O = unknown>(output: O): UseCase<I, O> {
  return { name: "test.stub", execute: async () => output };
}

/** Semua use case tulis palsu; yang hasilnya menentukan tag bisa diatur. */
function fakeWrites(options: { poStatus?: "received" | "ordered" } = {}) {
  const any = () => stub(undefined);
  const page = () =>
    stub({
      id: "p-1",
      page: "home",
      section: "hero",
      status: "published" as const,
      data: {} as never,
      createdAt: "",
      createdBy: "",
      updatedAt: "",
      updatedBy: "",
    });
  const purchaseOrder = { status: options.poStatus ?? "received" } as Awaited<
    ReturnType<StorefrontWrites["purchasing"]["updatePurchaseOrder"]["execute"]>
  >;
  return {
    catalog: {
      createProduct: any(),
      duplicateProduct: any(),
      importProductsCsv: any(),
      updateProduct: any(),
      deleteProduct: any(),
      createVariant: any(),
      updateVariant: any(),
      deleteVariant: any(),
      adjustStock: any(),
      uploadProductImages: any(),
      updateProductImage: any(),
      deleteProductImage: any(),
      createCareInstruction: any(),
      updateCareInstruction: any(),
      deleteCareInstruction: any(),
      createColor: any(),
      updateColor: any(),
      deleteColor: any(),
      createFinish: any(),
      deleteFinish: any(),
      createCategory: any(),
      updateCategory: any(),
      deleteCategory: any(),
      createRoomType: any(),
      updateRoomType: any(),
      deleteRoomType: any(),
    },
    stock: { adjustBySku: any(), bulkAdjust: any() },
    purchasing: { updatePurchaseOrder: stub(purchaseOrder) },
    pos: { create: any() },
    order: { createManual: any(), updateOrderStatus: stub<UpdateOrderStatusInput>(undefined) },
    marketplace: { log: any(), importCsv: any(), delete: any() },
    collection: { createCollection: any(), updateCollection: any(), deleteCollection: any() },
    cms: { createPage: page(), updatePage: page() },
    career: {
      createJob: any(),
      updateJob: any(),
      deleteJob: any(),
      updateDepartment: any(),
      deleteDepartment: any(),
      updateEmploymentType: any(),
      deleteEmploymentType: any(),
    },
  } satisfies StorefrontWrites;
}

function setup(options?: Parameters<typeof fakeWrites>[0]) {
  const cache = new FakeStorefrontCache();
  const writes = fakeWrites(options);
  revalidateStorefrontAfterWrites(writes, cache);
  /** Menjalankan satu use case dan mengembalikan tag yang dibuang karenanya. */
  async function tagsOf<I>(useCase: UseCase<I, unknown>, input = {} as I) {
    cache.calls.length = 0;
    await useCase.execute(input, adminCtx("a-1"));
    return cache.calls;
  }
  return { cache, writes, tagsOf };
}

describe("revalidateStorefrontAfterWrites", () => {
  it("produk, stok, dan order offline membuang tag produk", async () => {
    const { writes, tagsOf } = setup();
    const useCases = [
      ...Object.entries(writes.catalog)
        .filter(([key]) => !/Category|RoomType/.test(key))
        .map(([, useCase]) => useCase),
      writes.stock.adjustBySku,
      writes.stock.bulkAdjust,
      writes.pos.create,
      writes.order.createManual,
      writes.marketplace.log,
      writes.marketplace.importCsv,
      writes.marketplace.delete,
    ];
    for (const useCase of useCases) expect(await tagsOf(useCase)).toEqual([PRODUCT_TAGS]);
  });

  it("kategori, room type, collection, CMS, dan karier membuang tagnya sendiri", async () => {
    const { writes, tagsOf } = setup();
    for (const useCase of [
      writes.catalog.createCategory,
      writes.catalog.updateCategory,
      writes.catalog.deleteCategory,
      writes.catalog.createRoomType,
      writes.catalog.updateRoomType,
      writes.catalog.deleteRoomType,
    ]) {
      expect(await tagsOf(useCase)).toEqual([TAXONOMY_TAGS]);
    }
    for (const useCase of Object.values(writes.collection)) {
      expect(await tagsOf(useCase)).toEqual([COLLECTION_TAGS]);
    }
    for (const useCase of Object.values(writes.cms)) {
      expect(await tagsOf(useCase)).toEqual([["pages:home"]]);
    }
    for (const useCase of Object.values(writes.career)) {
      expect(await tagsOf(useCase)).toEqual([["careers"]]);
    }
  });

  it("PO hanya membuang tag saat barang diterima, status order hanya saat dibatalkan", async () => {
    const received = setup({ poStatus: "received" });
    expect(await received.tagsOf(received.writes.purchasing.updatePurchaseOrder)).toEqual([
      PRODUCT_TAGS,
    ]);
    const ordered = setup({ poStatus: "ordered" });
    expect(await ordered.tagsOf(ordered.writes.purchasing.updatePurchaseOrder)).toEqual([]);

    const { writes, tagsOf } = received;
    const update = writes.order.updateOrderStatus;
    expect(await tagsOf(update, { id: "o-1", status: "cancelled" })).toEqual([PRODUCT_TAGS]);
    expect(await tagsOf(update, { id: "o-1", status: "processing" })).toEqual([]);
  });

  it("use case asli: dibuang setelah commit, tidak dibuang saat gagal", async () => {
    const access = createFakeAccess();
    const events: string[] = [];
    const uow: typeof access.uow = {
      run: async (work) => {
        const result = await access.uow.run(work);
        events.push("commit");
        return result;
      },
    } as typeof access.uow;
    let counter = 0;
    const ids = { next: () => `id-${++counter}` };
    const deps = { collections: access.collections, media: access.media, uow, ids };
    const writes = {
      ...fakeWrites(),
      collection: {
        createCollection: new CreateCollectionUseCase(deps),
        updateCollection: new UpdateCollectionUseCase(deps),
        deleteCollection: new DeleteCollectionUseCase({ collections: access.collections }),
      },
    };
    revalidateStorefrontAfterWrites(writes, { invalidate: () => events.push("invalidate") });
    const { createCollection, updateCollection, deleteCollection } = writes.collection;

    const created = await createCollection.execute(
      { name: "Teak", status: "published", variantIds: [] },
      adminCtx("a-1"),
    );
    expect(events).toEqual(["commit", "invalidate"]);

    events.length = 0;
    await updateCollection.execute({ id: created.id, name: "Teak Baru" }, adminCtx("a-1"));
    expect(events).toEqual(["commit", "invalidate"]);

    events.length = 0;
    await expect(deleteCollection.execute({ id: "tidak-ada" }, adminCtx("a-1"))).rejects.toThrow(
      NotFoundError,
    );
    expect(events).toEqual([]);
  });
});

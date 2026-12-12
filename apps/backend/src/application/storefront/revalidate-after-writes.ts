import type { PageDto } from "@khena/shared";
import type { PurchaseOrderWithItems } from "../../domain/purchasing/purchase-order";
import type { UpdateOrderStatusInput } from "../order/update-order-status.use-case";
import type { StorefrontCache } from "../ports/storefront-cache.port";
import type { UseCase } from "../shared/use-case";

// Nama tag milik webclient (instruksi 17); jangan diubah.
const PRODUCT_TAGS = ["products", "products:detail", "collections"];
const TAXONOMY_TAGS = ["categories", "navigation", "products"];
const COLLECTION_TAGS = ["collections", "navigation", "products"];
const CAREER_TAGS = ["careers"];

// Input/output diabaikan `after` untuk tag tetap, jadi use case apa pun bisa masuk daftar.
type AnyUseCase = UseCase<never, unknown>;

/** Use case admin yang hasilnya terlihat di storefront. Checkout dan webhook sengaja tidak ada. */
export interface StorefrontWrites {
  catalog: {
    createProduct: AnyUseCase;
    duplicateProduct: AnyUseCase;
    importProductsCsv: AnyUseCase;
    updateProduct: AnyUseCase;
    deleteProduct: AnyUseCase;
    createVariant: AnyUseCase;
    updateVariant: AnyUseCase;
    deleteVariant: AnyUseCase;
    adjustStock: AnyUseCase;
    uploadProductImages: AnyUseCase;
    updateProductImage: AnyUseCase;
    deleteProductImage: AnyUseCase;
    createCareInstruction: AnyUseCase;
    updateCareInstruction: AnyUseCase;
    deleteCareInstruction: AnyUseCase;
    createColor: AnyUseCase;
    updateColor: AnyUseCase;
    deleteColor: AnyUseCase;
    createFinish: AnyUseCase;
    deleteFinish: AnyUseCase;
    createCategory: AnyUseCase;
    updateCategory: AnyUseCase;
    deleteCategory: AnyUseCase;
    createRoomType: AnyUseCase;
    updateRoomType: AnyUseCase;
    deleteRoomType: AnyUseCase;
  };
  stock: { adjustBySku: AnyUseCase; bulkAdjust: AnyUseCase };
  purchasing: { updatePurchaseOrder: UseCase<never, PurchaseOrderWithItems> };
  pos: { create: AnyUseCase };
  order: { createManual: AnyUseCase; updateOrderStatus: UseCase<UpdateOrderStatusInput, unknown> };
  marketplace: { log: AnyUseCase; importCsv: AnyUseCase; delete: AnyUseCase };
  collection: {
    createCollection: AnyUseCase;
    updateCollection: AnyUseCase;
    deleteCollection: AnyUseCase;
  };
  cms: { createPage: UseCase<never, PageDto>; updatePage: UseCase<never, PageDto> };
  career: {
    createJob: AnyUseCase;
    updateJob: AnyUseCase;
    deleteJob: AnyUseCase;
    updateDepartment: AnyUseCase;
    deleteDepartment: AnyUseCase;
    updateEmploymentType: AnyUseCase;
    deleteEmploymentType: AnyUseCase;
  };
}

/**
 * Membungkus `execute` supaya cache storefront dibuang SETELAH use case selesai (transaksinya sudah
 * commit). Use case yang gagal melempar sebelum sampai ke `invalidate`.
 */
function after<I, O>(
  storefront: StorefrontCache,
  useCase: UseCase<I, O>,
  tags: (input: I, output: O) => string[],
): void {
  const execute = useCase.execute.bind(useCase);
  useCase.execute = async (input, ctx) => {
    const output = await execute(input, ctx);
    const changed = tags(input, output);
    if (changed.length > 0) storefront.invalidate(changed);
    return output;
  };
}

/** Satu-satunya daftar "aksi admin → tag storefront". Dipanggil sekali oleh composition root. */
export function revalidateStorefrontAfterWrites(
  useCases: StorefrontWrites,
  storefront: StorefrontCache,
): void {
  const always = (tags: string[], writes: AnyUseCase[]) => {
    for (const useCase of writes) after(storefront, useCase, () => [...tags]);
  };
  const { catalog, career, collection, marketplace, stock } = useCases;

  always(PRODUCT_TAGS, [
    catalog.createProduct,
    catalog.duplicateProduct,
    catalog.importProductsCsv,
    catalog.updateProduct,
    catalog.deleteProduct,
    catalog.createVariant,
    catalog.updateVariant,
    catalog.deleteVariant,
    catalog.adjustStock,
    catalog.uploadProductImages,
    catalog.updateProductImage,
    catalog.deleteProductImage,
    catalog.createCareInstruction,
    catalog.updateCareInstruction,
    catalog.deleteCareInstruction,
    catalog.createColor,
    catalog.updateColor,
    catalog.deleteColor,
    catalog.createFinish,
    catalog.deleteFinish,
    stock.adjustBySku,
    stock.bulkAdjust,
    // Order offline memotong/mengembalikan stok yang tampil di storefront.
    useCases.pos.create,
    useCases.order.createManual,
    marketplace.log,
    marketplace.importCsv,
    marketplace.delete,
  ]);
  always(TAXONOMY_TAGS, [
    catalog.createCategory,
    catalog.updateCategory,
    catalog.deleteCategory,
    catalog.createRoomType,
    catalog.updateRoomType,
    catalog.deleteRoomType,
  ]);
  always(COLLECTION_TAGS, [
    collection.createCollection,
    collection.updateCollection,
    collection.deleteCollection,
  ]);
  always(CAREER_TAGS, [
    career.createJob,
    career.updateJob,
    career.deleteJob,
    career.updateDepartment,
    career.deleteDepartment,
    career.updateEmploymentType,
    career.deleteEmploymentType,
  ]);

  // Stok hanya berubah saat PO diterima atau order dibatalkan.
  after(storefront, useCases.purchasing.updatePurchaseOrder, (_input, order) =>
    order.status === "received" ? [...PRODUCT_TAGS] : [],
  );
  after(storefront, useCases.order.updateOrderStatus, (input) =>
    input.status === "cancelled" ? [...PRODUCT_TAGS] : [],
  );
  after(storefront, useCases.cms.createPage, (_input, page) => [`pages:${page.page}`]);
  after(storefront, useCases.cms.updatePage, (_input, page) => [`pages:${page.page}`]);
}

import { AdjustStockUseCase } from "../../src/application/catalog/adjust-stock.use-case";
import { CreateProductUseCase } from "../../src/application/catalog/create-product.use-case";
import { CreateVariantUseCase } from "../../src/application/catalog/create-variant.use-case";
import { DeleteProductUseCase } from "../../src/application/catalog/delete-product.use-case";
import { DeleteProductImageUseCase } from "../../src/application/catalog/delete-product-image.use-case";
import { DeleteVariantUseCase } from "../../src/application/catalog/delete-variant.use-case";
import { DuplicateProductUseCase } from "../../src/application/catalog/duplicate-product.use-case";
import { GetProductUseCase } from "../../src/application/catalog/get-product.use-case";
import {
  GetPublicProductByIdUseCase,
  GetPublicProductUseCase,
} from "../../src/application/catalog/get-public-product.use-case";
import { ListProductsUseCase } from "../../src/application/catalog/list-products.use-case";
import { ListPublicCategoriesUseCase } from "../../src/application/catalog/list-public-categories.use-case";
import { ListPublicCollectionsUseCase } from "../../src/application/catalog/list-public-collections.use-case";
import { ListPublicProductsUseCase } from "../../src/application/catalog/list-public-products.use-case";
import { ListRelatedPublicProductsUseCase } from "../../src/application/catalog/list-related-public-products.use-case";
import { ListStockMovementsUseCase } from "../../src/application/catalog/list-stock-movements.use-case";
import {
  ExportProductsCsvUseCase,
  ImportProductsCsvUseCase,
} from "../../src/application/catalog/product-csv-use-cases";
import { ProductStatsUseCase } from "../../src/application/catalog/product-stats.use-case";
import { UpdateProductUseCase } from "../../src/application/catalog/update-product.use-case";
import { UpdateProductImageUseCase } from "../../src/application/catalog/update-product-image.use-case";
import { UpdateVariantUseCase } from "../../src/application/catalog/update-variant.use-case";
import { UploadProductImagesUseCase } from "../../src/application/catalog/upload-product-images.use-case";
import { NodeCsvCodec } from "../../src/infrastructure/csv/csv-codec";
import { FakeFileTypeDetector } from "../fakes/fake-file-type-detector";
import { InMemoryFileStorage } from "../fakes/in-memory-file-storage";
import { InMemoryLogger } from "../fakes/in-memory-logger";
import { InMemoryPublicCatalogQuery } from "../fakes/in-memory-public-catalog.query";
import { createFakeAccess } from "./fake-access";

/** Semua use case katalog (produk, varian, stok) dirangkai dengan fake, plus kategori dan warna contoh. */
export function setupCatalog() {
  const access = createFakeAccess();
  const { categories, colors, products, variants, stock, productImages, uow } = access;
  let counter = 0;
  const ids = { next: () => `id-${++counter}` };
  const storage = new InMemoryFileStorage();
  const logger = new InMemoryLogger();
  const detector = new FakeFileTypeDetector();

  const sofa = categories.seed({ name: "Sofa", slug: "sofa" });
  const black = colors.seed({ name: "Hitam", hexCode: "#000000" });
  const white = colors.seed({ name: "Putih", hexCode: "#FFFFFF" });

  const publicCatalog = new InMemoryPublicCatalogQuery(access.catalogStore, access.mediaStore);
  const base = {
    products,
    variants,
    stock,
    productImages,
    media: access.media,
    careInstructions: access.careInstructions,
    collections: access.collections,
    categories,
    colors,
    ids,
    uow,
    storage,
    csv: new NodeCsvCodec(),
  };
  const createProduct = new CreateProductUseCase(base);
  return {
    access,
    store: access.catalogStore,
    sofa,
    black,
    white,
    repos: { categories, colors, products, variants, stock, productImages },
    logger,
    storage,
    createProduct,
    duplicateProduct: new DuplicateProductUseCase(base),
    productStats: new ProductStatsUseCase({ products }),
    exportCsv: new ExportProductsCsvUseCase(base),
    importCsv: new ImportProductsCsvUseCase({ ...base, createProduct }),
    updateProduct: new UpdateProductUseCase(base),
    deleteProduct: new DeleteProductUseCase({ products, uow }),
    getProduct: new GetProductUseCase(base),
    listProducts: new ListProductsUseCase({ products, storage }),
    createVariant: new CreateVariantUseCase({ ...base, colors, ids, uow }),
    updateVariant: new UpdateVariantUseCase({ ...base, colors }),
    deleteVariant: new DeleteVariantUseCase({ products, variants }),
    adjustStock: new AdjustStockUseCase({ ids, uow }),
    listMovements: new ListStockMovementsUseCase({ variants, stock }),
    uploadImages: new UploadProductImagesUseCase({
      products,
      variants,
      storage,
      detector,
      ids,
      uow,
      logger,
    }),
    updateImage: new UpdateProductImageUseCase({ productImages, variants, storage }),
    deleteImage: new DeleteProductImageUseCase({ productImages }),
    listPublic: new ListPublicProductsUseCase({ catalog: publicCatalog, storage }),
    getPublic: new GetPublicProductUseCase({ catalog: publicCatalog, storage }),
    getPublicById: new GetPublicProductByIdUseCase({ catalog: publicCatalog, storage }),
    related: new ListRelatedPublicProductsUseCase({ catalog: publicCatalog, storage }),
    listCollections: new ListPublicCollectionsUseCase({ catalog: publicCatalog, storage }),
    listRooms: new ListPublicCategoriesUseCase({ catalog: publicCatalog }),
  };
}

export type CatalogSetup = ReturnType<typeof setupCatalog>;

/** Input produk valid dengan dua varian (SOFA-001-BLK stok 5, SOFA-001-WHT stok 0). */
export function productInput(setup: CatalogSetup, overrides: Record<string, unknown> = {}) {
  return {
    categoryId: setup.sofa.id,
    name: "Sofa Alpha",
    baseSku: "SOFA-001",
    description: "Sofa nyaman",
    status: "published" as const,
    weightGrams: 40_000,
    variants: [
      {
        sku: "SOFA-001-BLK",
        colorId: setup.black.id,
        price: 4_500_000,
        discountPercent: 10,
        visibility: "visible" as const,
        initialStock: 5,
      },
      {
        sku: "SOFA-001-WHT",
        colorId: setup.white.id,
        price: 4_500_000,
        visibility: "visible" as const,
      },
    ],
    ...overrides,
  };
}

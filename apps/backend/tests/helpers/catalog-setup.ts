import { AdjustStockUseCase } from "../../src/application/catalog/adjust-stock.use-case";
import { CreateProductUseCase } from "../../src/application/catalog/create-product.use-case";
import { CreateVariantUseCase } from "../../src/application/catalog/create-variant.use-case";
import { DeleteProductUseCase } from "../../src/application/catalog/delete-product.use-case";
import { DeleteVariantUseCase } from "../../src/application/catalog/delete-variant.use-case";
import { GetProductUseCase } from "../../src/application/catalog/get-product.use-case";
import { ListProductsUseCase } from "../../src/application/catalog/list-products.use-case";
import { ListStockMovementsUseCase } from "../../src/application/catalog/list-stock-movements.use-case";
import { UpdateProductUseCase } from "../../src/application/catalog/update-product.use-case";
import { UpdateVariantUseCase } from "../../src/application/catalog/update-variant.use-case";
import { InMemoryFileStorage } from "../fakes/in-memory-file-storage";
import { createFakeAccess } from "./fake-access";

/** Semua use case katalog (produk, varian, stok) dirangkai dengan fake, plus kategori dan warna contoh. */
export function setupCatalog() {
  const access = createFakeAccess();
  const { categories, colors, products, variants, stock, uow } = access;
  let counter = 0;
  const ids = { next: () => `id-${++counter}` };
  const storage = new InMemoryFileStorage();

  const sofa = categories.seed({ name: "Sofa", slug: "sofa" });
  const black = colors.seed({ name: "Hitam", hexCode: "#000000" });
  const white = colors.seed({ name: "Putih", hexCode: "#FFFFFF" });

  const base = { products, variants, stock };
  return {
    access,
    store: access.catalogStore,
    sofa,
    black,
    white,
    repos: { categories, colors, products, variants, stock },
    storage,
    createProduct: new CreateProductUseCase({ ...base, categories, colors, ids, uow }),
    updateProduct: new UpdateProductUseCase({ ...base, categories }),
    deleteProduct: new DeleteProductUseCase({ products, uow }),
    getProduct: new GetProductUseCase(base),
    listProducts: new ListProductsUseCase({ products, storage }),
    createVariant: new CreateVariantUseCase({ ...base, colors, ids, uow }),
    updateVariant: new UpdateVariantUseCase({ ...base, colors }),
    deleteVariant: new DeleteVariantUseCase({ products, variants }),
    adjustStock: new AdjustStockUseCase({ ids, uow }),
    listMovements: new ListStockMovementsUseCase({ variants, stock }),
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
        compareAtPrice: 5_000_000,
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

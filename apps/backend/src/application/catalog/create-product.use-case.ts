import type { ProductStatus, VariantVisibility } from "@khena/shared";
import type { CategoryRepository } from "../../domain/catalog/category.repository";
import type { ColorRepository } from "../../domain/catalog/color.repository";
import {
  assertPublishable,
  assertValidBaseSku,
  assertValidDimension,
  assertValidMinStockAlert,
  assertValidWeight,
  normalizeSku,
} from "../../domain/catalog/product";
import type { ProductRepository } from "../../domain/catalog/product.repository";
import type { ProductImageRepository } from "../../domain/catalog/product-image.repository";
import { assertValidInitialStock } from "../../domain/catalog/stock";
import type { StockRepository } from "../../domain/catalog/stock.repository";
import {
  assertNoDuplicateSkus,
  assertValidCompareAtPrice,
  assertValidPrice,
  assertVariantSku,
  MAX_VARIANTS_PER_PRODUCT,
} from "../../domain/catalog/variant";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";
import { assertValidSlug, slugify } from "../../domain/shared/slug";
import type { FileStorage } from "../ports/file-storage.port";
import type { IdGenerator } from "../ports/id-generator.port";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { loadProductDetail, type ProductDetail } from "./product-detail";

export interface NewVariantInput {
  sku: string;
  colorId?: string | null;
  price: number;
  compareAtPrice?: number | null;
  visibility: VariantVisibility;
  sortOrder?: number;
  initialStock?: number;
}

export interface CreateProductInput {
  categoryId: string;
  name: string;
  slug?: string;
  baseSku: string;
  description: string;
  materials?: string | null;
  status: ProductStatus;
  weightGrams: number;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  minStockAlert?: number;
  variants: NewVariantInput[];
}

export class CreateProductUseCase implements UseCase<CreateProductInput, ProductDetail> {
  readonly name = "catalog.product.create";

  constructor(
    private readonly deps: {
      products: ProductRepository;
      variants: VariantRepository;
      stock: StockRepository;
      productImages: ProductImageRepository;
      storage: FileStorage;
      categories: CategoryRepository;
      colors: ColorRepository;
      ids: IdGenerator;
      uow: UnitOfWork;
    },
  ) {}

  async execute(input: CreateProductInput, ctx: ActionContext): Promise<ProductDetail> {
    // 1. Validasi aturan bisnis (tanpa menyentuh DB).
    const baseSku = normalizeSku(input.baseSku);
    assertValidBaseSku(baseSku);
    assertValidWeight(input.weightGrams);
    assertValidDimension(input.lengthCm);
    assertValidDimension(input.widthCm);
    assertValidDimension(input.heightCm);
    assertValidMinStockAlert(input.minStockAlert ?? 0);
    const slug = input.slug?.trim() || slugify(input.name);
    assertValidSlug(slug);

    if (input.variants.length < 1)
      throw new BusinessRuleError("product requires at least one variant");
    if (input.variants.length > MAX_VARIANTS_PER_PRODUCT) {
      throw new BusinessRuleError(`product allows at most ${MAX_VARIANTS_PER_PRODUCT} variants`);
    }
    const variants = input.variants.map((variant) => ({
      ...variant,
      sku: normalizeSku(variant.sku),
      compareAtPrice: variant.compareAtPrice ?? null,
      colorId: variant.colorId ?? null,
      initialStock: variant.initialStock ?? 0,
    }));
    for (const variant of variants) {
      assertVariantSku(baseSku, variant.sku);
      assertValidPrice(variant.price);
      assertValidCompareAtPrice(variant.price, variant.compareAtPrice);
      assertValidInitialStock(variant.initialStock);
    }
    assertNoDuplicateSkus(variants.map((variant) => variant.sku));
    if (input.status === "published") assertPublishable(variants);

    // 2. Rujukan dan keunikan.
    if (!(await this.deps.categories.findById(input.categoryId))) {
      throw new NotFoundError("category not found");
    }
    for (const colorId of new Set(variants.map((v) => v.colorId).filter((id) => id !== null))) {
      if (!(await this.deps.colors.findById(colorId))) throw new NotFoundError("color not found");
    }
    if (await this.deps.products.findBySlug(slug)) throw new ConflictError("slug already exists");
    if (await this.deps.products.findByBaseSku(baseSku)) {
      throw new ConflictError("base sku already exists");
    }
    if ((await this.deps.variants.findBySkus(variants.map((v) => v.sku))).length > 0) {
      throw new ConflictError("sku already exists");
    }

    // 3. Satu transaksi: produk, varian, dan ledger stok awal.
    const productId = this.deps.ids.next();
    await this.deps.uow.run(async (repos) => {
      await repos.products.create(
        {
          id: productId,
          categoryId: input.categoryId,
          name: input.name.trim(),
          slug,
          baseSku,
          description: input.description,
          materials: input.materials ?? null,
          status: input.status,
          weightGrams: input.weightGrams,
          lengthCm: input.lengthCm ?? null,
          widthCm: input.widthCm ?? null,
          heightCm: input.heightCm ?? null,
          minStockAlert: input.minStockAlert ?? 0,
        },
        ctx.actor,
      );
      const created = await repos.variants.createMany(
        variants.map((variant, index) => ({
          id: this.deps.ids.next(),
          productId,
          sku: variant.sku,
          colorId: variant.colorId,
          price: variant.price,
          compareAtPrice: variant.compareAtPrice,
          visibility: variant.visibility,
          sortOrder: variant.sortOrder ?? index,
        })),
        ctx.actor,
      );
      const initial = created.flatMap((row, index) => {
        const quantity = variants[index]?.initialStock ?? 0;
        return quantity > 0
          ? [
              {
                id: this.deps.ids.next(),
                variantId: row.id,
                quantity,
                reason: "initial" as const,
                referenceId: null,
                note: null,
              },
            ]
          : [];
      });
      await repos.stock.append(initial, ctx.actor);
    });
    return loadProductDetail(this.deps, productId);
  }
}

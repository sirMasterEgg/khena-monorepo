import type { ProductStatus } from "@khena/shared";
import type { CategoryRepository } from "../../domain/catalog/category.repository";
import {
  assertPublishable,
  assertValidBaseSku,
  assertValidDimension,
  assertValidMinStockAlert,
  assertValidWeight,
  normalizeSku,
} from "../../domain/catalog/product";
import type { NewProduct, ProductRepository } from "../../domain/catalog/product.repository";
import type { ProductImageRepository } from "../../domain/catalog/product-image.repository";
import type { StockRepository } from "../../domain/catalog/stock.repository";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";
import { assertValidSlug } from "../../domain/shared/slug";
import type { FileStorage } from "../ports/file-storage.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { loadProductDetail, type ProductDetail } from "./product-detail";

export interface UpdateProductInput {
  id: string;
  categoryId?: string;
  name?: string;
  slug?: string;
  baseSku?: string;
  description?: string;
  materials?: string | null;
  status?: ProductStatus;
  weightGrams?: number;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  minStockAlert?: number;
}

export class UpdateProductUseCase implements UseCase<UpdateProductInput, ProductDetail> {
  readonly name = "catalog.product.update";

  constructor(
    private readonly deps: {
      products: ProductRepository;
      variants: VariantRepository;
      stock: StockRepository;
      productImages: ProductImageRepository;
      storage: FileStorage;
      categories: CategoryRepository;
    },
  ) {}

  async execute(input: UpdateProductInput, ctx: ActionContext): Promise<ProductDetail> {
    const existing = await this.deps.products.findById(input.id);
    if (!existing) throw new NotFoundError("product not found");
    const variants = await this.deps.variants.listByProduct(existing.id);

    const patch: Partial<Omit<NewProduct, "id">> = {};

    if (input.categoryId !== undefined && input.categoryId !== existing.categoryId) {
      if (!(await this.deps.categories.findById(input.categoryId))) {
        throw new NotFoundError("category not found");
      }
      patch.categoryId = input.categoryId;
    }
    if (input.name !== undefined) patch.name = input.name.trim();
    if (input.description !== undefined) patch.description = input.description;
    if (input.materials !== undefined) patch.materials = input.materials;

    if (input.weightGrams !== undefined) {
      assertValidWeight(input.weightGrams);
      patch.weightGrams = input.weightGrams;
    }
    for (const key of ["lengthCm", "widthCm", "heightCm"] as const) {
      const value = input[key];
      if (value !== undefined) {
        assertValidDimension(value);
        patch[key] = value;
      }
    }
    if (input.minStockAlert !== undefined) {
      assertValidMinStockAlert(input.minStockAlert);
      patch.minStockAlert = input.minStockAlert;
    }

    if (input.slug !== undefined && input.slug !== existing.slug) {
      assertValidSlug(input.slug);
      const owner = await this.deps.products.findBySlug(input.slug);
      if (owner && owner.id !== existing.id) throw new ConflictError("slug already exists");
      patch.slug = input.slug;
    }

    if (input.baseSku !== undefined) {
      const baseSku = normalizeSku(input.baseSku);
      if (baseSku !== existing.baseSku) {
        // Varian memakai baseSku sebagai awalan SKU, jadi mengubahnya setelah ada varian merusak konsistensi.
        if (variants.length > 0) throw new BusinessRuleError("base sku cannot be changed");
        assertValidBaseSku(baseSku);
        const owner = await this.deps.products.findByBaseSku(baseSku);
        if (owner && owner.id !== existing.id) throw new ConflictError("base sku already exists");
        patch.baseSku = baseSku;
      }
    }

    if (input.status !== undefined) {
      if (input.status === "published") assertPublishable(variants);
      patch.status = input.status;
    }

    if (Object.keys(patch).length > 0) {
      await this.deps.products.update(existing.id, patch, ctx.actor);
    }
    return loadProductDetail(this.deps, existing.id);
  }
}

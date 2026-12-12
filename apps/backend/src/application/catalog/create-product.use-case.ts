import type { ProductStatus, VariantVisibility } from "@khena/shared";
import type { CareInstructionRepository } from "../../domain/catalog/care-instruction";
import type { CategoryRepository } from "../../domain/catalog/category.repository";
import type { ColorRepository } from "../../domain/catalog/color.repository";
import {
  assertPublishable,
  assertValidBaseSku,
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
  assertVariantSku,
  MAX_VARIANTS_PER_PRODUCT,
} from "../../domain/catalog/variant";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import type { CollectionRepository } from "../../domain/collection/collection.repository";
import type { MediaRepository } from "../../domain/media/media.repository";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";
import { assertValidSlug, slugify } from "../../domain/shared/slug";
import type { FileStorage } from "../ports/file-storage.port";
import type { IdGenerator } from "../ports/id-generator.port";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { loadProductDetail, type ProductDetail } from "./product-detail";
import {
  assertCareInstructionsExist,
  assertUnique,
  boxDimensionPatch,
  type DimensionInput,
  imageRowsFromMedia,
  loadReadyImages,
  productDimensionPatch,
  resolvePricing,
} from "./product-extras";
import { appendStockMovements } from "./stock-movements";

export interface NewVariantInput {
  sku: string;
  colorId?: string | null;
  price: number;
  /** Harga coret dihitung dari diskon; tidak diterima dari client. */
  discountPercent?: number | null;
  capitalPrice?: number;
  marketplacePrice?: number | null;
  visibility: VariantVisibility;
  sortOrder?: number;
  initialStock?: number;
  imageMediaIds?: string[];
}

export interface CreateProductInput {
  categoryId: string;
  name: string;
  slug?: string;
  baseSku: string;
  description: string;
  materials?: string | null;
  status: ProductStatus;
  /** Dimensi produk: bisa lewat `productDimension` atau field datar (weightGrams dkk). */
  weightGrams?: number;
  depthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  productDimension?: DimensionInput;
  boxDimension?: DimensionInput;
  minStockAlert?: number;
  careInstructionIds?: string[];
  /** Showcase produk (media library), urut. */
  mediaIds?: string[];
  /** Varian baru ikut ditambahkan ke collection ini. */
  collectionId?: string | null;
  variants: NewVariantInput[];
}

export interface CreateProductDeps {
  products: ProductRepository;
  variants: VariantRepository;
  stock: StockRepository;
  productImages: ProductImageRepository;
  media: MediaRepository;
  careInstructions: CareInstructionRepository;
  collections: CollectionRepository;
  storage: FileStorage;
  categories: CategoryRepository;
  colors: ColorRepository;
  ids: IdGenerator;
  uow: UnitOfWork;
}

export class CreateProductUseCase implements UseCase<CreateProductInput, ProductDetail> {
  readonly name = "catalog.product.create";

  constructor(private readonly deps: CreateProductDeps) {}

  async execute(input: CreateProductInput, ctx: ActionContext): Promise<ProductDetail> {
    // 1. Validasi aturan bisnis (tanpa menyentuh DB).
    const baseSku = normalizeSku(input.baseSku);
    assertValidBaseSku(baseSku);
    const dimensions = productDimensionPatch(input.productDimension, input);
    if (dimensions.weightGrams === undefined) throw new BusinessRuleError("invalid weight");
    assertValidWeight(dimensions.weightGrams);
    const box = boxDimensionPatch(input.boxDimension);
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
      pricing: resolvePricing(null, variant),
      colorId: variant.colorId ?? null,
      initialStock: variant.initialStock ?? 0,
      imageMediaIds: variant.imageMediaIds ?? [],
    }));
    for (const variant of variants) {
      assertVariantSku(baseSku, variant.sku);
      assertValidInitialStock(variant.initialStock);
      assertUnique(variant.imageMediaIds, "variant image");
    }
    assertNoDuplicateSkus(variants.map((variant) => variant.sku));
    if (input.status === "published") assertPublishable(variants);
    const mediaIds = input.mediaIds ?? [];
    assertUnique(mediaIds, "showcase media");
    const careInstructionIds = input.careInstructionIds ?? [];
    assertUnique(careInstructionIds, "care instruction");

    // 2. Rujukan dan keunikan.
    if (!(await this.deps.categories.findById(input.categoryId))) {
      throw new NotFoundError("category not found");
    }
    for (const colorId of new Set(variants.map((v) => v.colorId).filter((id) => id !== null))) {
      if (!(await this.deps.colors.findById(colorId))) throw new NotFoundError("color not found");
    }
    if (input.collectionId && !(await this.deps.collections.findById(input.collectionId))) {
      throw new NotFoundError("collection not found");
    }
    await assertCareInstructionsExist(this.deps.careInstructions, careInstructionIds);
    const files = await loadReadyImages(this.deps.media, [
      ...mediaIds,
      ...variants.flatMap((v) => v.imageMediaIds),
      ...[dimensions.productDimensionMediaId, box.boxDimensionMediaId].filter((id): id is string =>
        Boolean(id),
      ),
    ]);
    if (await this.deps.products.findBySlug(slug)) throw new ConflictError("slug already exists");
    if (await this.deps.products.findByBaseSku(baseSku)) {
      throw new ConflictError("base sku already exists");
    }
    if ((await this.deps.variants.findBySkus(variants.map((v) => v.sku))).length > 0) {
      throw new ConflictError("sku already exists");
    }

    // 3. Satu transaksi: produk, relasi, varian, gambar varian, ledger stok awal, collection.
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
          weightGrams: dimensions.weightGrams as number,
          depthCm: dimensions.depthCm ?? null,
          widthCm: dimensions.widthCm ?? null,
          heightCm: dimensions.heightCm ?? null,
          productDimensionMediaId: dimensions.productDimensionMediaId ?? null,
          boxWidthCm: box.boxWidthCm ?? null,
          boxDepthCm: box.boxDepthCm ?? null,
          boxHeightCm: box.boxHeightCm ?? null,
          boxWeightGrams: box.boxWeightGrams ?? null,
          boxDimensionMediaId: box.boxDimensionMediaId ?? null,
          minStockAlert: input.minStockAlert ?? 0,
        },
        ctx.actor,
      );
      const newId = () => this.deps.ids.next();
      await repos.products.replaceMedia(productId, mediaIds, newId, ctx.actor);
      await repos.products.replaceCareInstructions(productId, careInstructionIds, newId, ctx.actor);
      const created = await repos.variants.createMany(
        variants.map((variant, index) => ({
          id: this.deps.ids.next(),
          productId,
          sku: variant.sku,
          colorId: variant.colorId,
          price: variant.pricing.price,
          compareAtPrice: variant.pricing.compareAtPrice,
          discountPercent: variant.pricing.discountPercent,
          capitalPrice: variant.pricing.capitalPrice,
          marketplacePrice: variant.pricing.marketplacePrice,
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
      await appendStockMovements(repos, initial, ctx, this.deps.ids);

      const images = created.flatMap((row, index) => {
        const ids = variants[index]?.imageMediaIds ?? [];
        const rows = ids.map((id) => files.get(id)).filter((f) => f !== undefined);
        return imageRowsFromMedia(this.deps.ids, productId, row.id, rows);
      });
      if (images.length > 0) await repos.productImages.createMany(images, ctx.actor);

      if (input.collectionId) {
        const current = (await repos.collections.listItems(input.collectionId)).map(
          (item) => item.variantId,
        );
        await repos.collections.replaceItems(
          input.collectionId,
          [...current, ...created.map((row) => row.id)],
          newId,
          ctx.actor,
        );
      }
    });
    return loadProductDetail(this.deps, productId);
  }
}

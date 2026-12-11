import {
  assertValidBaseSku,
  assertValidProductName,
  normalizeSku,
} from "../../domain/catalog/product";
import { assertNoDuplicateSkus, assertVariantSku } from "../../domain/catalog/variant";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";
import { assertValidSlug, slugCandidates, slugify } from "../../domain/shared/slug";
import type { IdGenerator } from "../ports/id-generator.port";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { loadProductDetail, type ProductDetail, type ProductDetailDeps } from "./product-detail";

export interface DuplicateProductInput {
  sourceId: string;
  name: string;
  /** SKU varian salinan = base SKU baru + akhiran SKU varian sumber. */
  baseSku: string;
}

export interface DuplicateProductDeps extends ProductDetailDeps {
  ids: IdGenerator;
  uow: UnitOfWork;
}

/**
 * Salinan produk (K42): selalu draft dengan stok 0 (tanpa baris ledger) dan tidak masuk collection
 * apa pun. Gambar memakai objek storage yang sama dengan sumber; aman karena menghapus gambar
 * tidak pernah menghapus objeknya.
 */
export class DuplicateProductUseCase implements UseCase<DuplicateProductInput, ProductDetail> {
  readonly name = "catalog.product.duplicate";

  constructor(private readonly deps: DuplicateProductDeps) {}

  async execute(input: DuplicateProductInput, ctx: ActionContext): Promise<ProductDetail> {
    const source = await this.deps.products.findById(input.sourceId);
    if (!source) throw new NotFoundError("product not found");
    const sourceVariants = await this.deps.variants.listByProduct(source.id);

    const name = input.name.trim();
    assertValidProductName(name);
    const baseSku = normalizeSku(input.baseSku);
    assertValidBaseSku(baseSku);

    const skus = sourceVariants.map((variant) => {
      if (!variant.sku.startsWith(`${source.baseSku}-`)) {
        throw new BusinessRuleError(`variant sku ${variant.sku} does not start with the base sku`);
      }
      const sku = `${baseSku}${variant.sku.slice(source.baseSku.length)}`;
      assertVariantSku(baseSku, sku);
      return sku;
    });
    assertNoDuplicateSkus(skus);

    if (await this.deps.products.findByBaseSku(baseSku)) {
      throw new ConflictError("base sku already exists");
    }
    if ((await this.deps.variants.findBySkus(skus)).length > 0) {
      throw new ConflictError("sku already exists");
    }
    const slug = await this.freeSlug(name);

    const [images, mediaIds, careInstructionIds] = await Promise.all([
      this.deps.productImages.listByProduct(source.id),
      this.deps.products.listMediaIds(source.id),
      this.deps.products.listCareInstructionIds(source.id),
    ]);

    const productId = this.deps.ids.next();
    const variantIds = new Map(
      sourceVariants.map((variant) => [variant.id, this.deps.ids.next()] as const),
    );
    // Gambar milik varian yang sudah dihapus tidak ikut disalin.
    const copiedImages = images.flatMap((image) => {
      const variantId = image.variantId ? variantIds.get(image.variantId) : null;
      if (variantId === undefined) return [];
      return [
        {
          id: this.deps.ids.next(),
          productId,
          variantId,
          mediaId: image.mediaId,
          objectKey: image.objectKey,
          mimeType: image.mimeType,
          sizeBytes: image.sizeBytes,
          altText: image.altText,
          sortOrder: image.sortOrder,
        },
      ];
    });

    await this.deps.uow.run(async (repos) => {
      await repos.products.create(
        {
          id: productId,
          categoryId: source.categoryId,
          name,
          slug,
          baseSku,
          description: source.description,
          materials: source.materials,
          status: "draft",
          weightGrams: source.weightGrams,
          depthCm: source.depthCm,
          widthCm: source.widthCm,
          heightCm: source.heightCm,
          productDimensionMediaId: source.productDimensionMediaId,
          boxWidthCm: source.boxWidthCm,
          boxDepthCm: source.boxDepthCm,
          boxHeightCm: source.boxHeightCm,
          boxWeightGrams: source.boxWeightGrams,
          boxDimensionMediaId: source.boxDimensionMediaId,
          minStockAlert: source.minStockAlert,
        },
        ctx.actor,
      );
      const newId = () => this.deps.ids.next();
      await repos.products.replaceMedia(productId, mediaIds, newId, ctx.actor);
      await repos.products.replaceCareInstructions(productId, careInstructionIds, newId, ctx.actor);
      await repos.variants.createMany(
        sourceVariants.map((variant, index) => ({
          id: variantIds.get(variant.id) as string,
          productId,
          sku: skus[index] as string,
          colorId: variant.colorId,
          price: variant.price,
          compareAtPrice: variant.compareAtPrice,
          discountPercent: variant.discountPercent,
          capitalPrice: variant.capitalPrice,
          marketplacePrice: variant.marketplacePrice,
          visibility: variant.visibility,
          sortOrder: variant.sortOrder,
        })),
        ctx.actor,
      );
      if (copiedImages.length > 0) await repos.productImages.createMany(copiedImages, ctx.actor);
    });
    return loadProductDetail(this.deps, productId);
  }

  private async freeSlug(name: string): Promise<string> {
    const base = slugify(name);
    assertValidSlug(base);
    for (const candidate of slugCandidates(base)) {
      if (!(await this.deps.products.findBySlug(candidate))) return candidate;
    }
    throw new ConflictError("slug already exists");
  }
}

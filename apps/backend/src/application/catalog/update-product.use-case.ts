import type { ProductStatus } from "@khena/shared";
import type { CareInstructionRepository } from "../../domain/catalog/care-instruction";
import type { CategoryRepository } from "../../domain/catalog/category.repository";
import type { ColorRepository } from "../../domain/catalog/color.repository";
import {
  assertPublishable,
  assertValidBaseSku,
  assertValidMinStockAlert,
  normalizeSku,
} from "../../domain/catalog/product";
import type { NewProduct, ProductRepository } from "../../domain/catalog/product.repository";
import type { ProductImageRepository } from "../../domain/catalog/product-image.repository";
import { assertValidInitialStock } from "../../domain/catalog/stock";
import type { StockRepository } from "../../domain/catalog/stock.repository";
import type { VariantWithColor } from "../../domain/catalog/variant";
import {
  assertNoDuplicateSkus,
  assertVariantSku,
  MAX_VARIANTS_PER_PRODUCT,
} from "../../domain/catalog/variant";
import type { VariantPatch, VariantRepository } from "../../domain/catalog/variant.repository";
import type { MediaRepository } from "../../domain/media/media.repository";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";
import { assertValidSlug } from "../../domain/shared/slug";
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
  type VariantUpsertInput,
} from "./product-extras";
import { appendStockMovements } from "./stock-movements";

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
  depthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  productDimension?: DimensionInput;
  boxDimension?: DimensionInput;
  minStockAlert?: number;
  /** Mengganti seluruh care instruction produk. */
  careInstructionIds?: string[];
  /** Mengganti seluruh showcase produk. */
  mediaIds?: string[];
  /**
   * Kalau dikirim, daftar ini adalah daftar varian final: ber-`id` = ubah, tanpa `id` = baru, varian
   * aktif yang tidak ada di daftar = di-soft delete.
   */
  variants?: VariantUpsertInput[];
}

export interface UpdateProductDeps {
  products: ProductRepository;
  variants: VariantRepository;
  stock: StockRepository;
  productImages: ProductImageRepository;
  media: MediaRepository;
  careInstructions: CareInstructionRepository;
  storage: FileStorage;
  categories: CategoryRepository;
  colors: ColorRepository;
  ids: IdGenerator;
  uow: UnitOfWork;
}

export class UpdateProductUseCase implements UseCase<UpdateProductInput, ProductDetail> {
  readonly name = "catalog.product.update";

  constructor(private readonly deps: UpdateProductDeps) {}

  async execute(input: UpdateProductInput, ctx: ActionContext): Promise<ProductDetail> {
    const existing = await this.deps.products.findById(input.id);
    if (!existing) throw new NotFoundError("product not found");
    const current = await this.deps.variants.listByProduct(existing.id);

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

    Object.assign(
      patch,
      productDimensionPatch(input.productDimension, input),
      boxDimensionPatch(input.boxDimension),
    );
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
        if (current.length > 0) throw new BusinessRuleError("base sku cannot be changed");
        assertValidBaseSku(baseSku);
        const owner = await this.deps.products.findByBaseSku(baseSku);
        if (owner && owner.id !== existing.id) throw new ConflictError("base sku already exists");
        patch.baseSku = baseSku;
      }
    }

    // Rencana varian: hasil akhir dihitung dulu supaya aturan published ↔ visible berlaku atas hasil akhir.
    const plan = input.variants ? await this.planVariants(existing, current, input.variants) : null;
    const finalVariants = plan ? plan.final : current;
    const status = input.status ?? existing.status;
    if (status === "published" && (input.status !== undefined || plan)) {
      assertPublishable(finalVariants);
    }
    if (input.status !== undefined) patch.status = input.status;

    // Relasi lain.
    const mediaIds = input.mediaIds;
    const careIds = input.careInstructionIds;
    if (mediaIds) assertUnique(mediaIds, "showcase media");
    if (careIds) {
      assertUnique(careIds, "care instruction");
      await assertCareInstructionsExist(this.deps.careInstructions, careIds);
    }
    const files = await loadReadyImages(this.deps.media, [
      ...(mediaIds ?? []),
      ...(plan?.imageMediaIds ?? []),
      ...[patch.productDimensionMediaId, patch.boxDimensionMediaId].filter((id): id is string =>
        Boolean(id),
      ),
    ]);

    const newId = () => this.deps.ids.next();
    await this.deps.uow.run(async (repos) => {
      if (Object.keys(patch).length > 0) await repos.products.update(existing.id, patch, ctx.actor);
      else await repos.products.update(existing.id, {}, ctx.actor);
      if (mediaIds) await repos.products.replaceMedia(existing.id, mediaIds, newId, ctx.actor);
      if (careIds) {
        await repos.products.replaceCareInstructions(existing.id, careIds, newId, ctx.actor);
      }
      if (!plan) return;
      for (const id of plan.remove) await repos.variants.softDelete(id, ctx.actor);
      for (const item of plan.update) {
        await repos.variants.update(item.id, item.patch, ctx.actor);
      }
      const created = await repos.variants.createMany(
        plan.create.map((item) => item.data),
        ctx.actor,
      );
      const initial = plan.create.flatMap((item, index) => {
        const row = created[index];
        return row && item.initialStock > 0
          ? [
              {
                id: this.deps.ids.next(),
                variantId: row.id,
                quantity: item.initialStock,
                reason: "initial" as const,
                referenceId: null,
                note: null,
              },
            ]
          : [];
      });
      await appendStockMovements(repos, initial, ctx, this.deps.ids);

      const replaceImages = [
        ...plan.update.map((item) => ({ variantId: item.id, ids: item.imageMediaIds })),
        ...plan.create.map((item, index) => ({
          variantId: created[index]?.id ?? "",
          ids: item.imageMediaIds,
        })),
      ];
      for (const { variantId, ids } of replaceImages) {
        if (!ids) continue;
        await repos.productImages.softDeleteMediaImages(existing.id, variantId, ctx.actor);
        const rows = ids.map((id) => files.get(id)).filter((f) => f !== undefined);
        const images = imageRowsFromMedia(this.deps.ids, existing.id, variantId, rows);
        if (images.length > 0) await repos.productImages.createMany(images, ctx.actor);
      }
      for (const id of plan.remove) {
        // Gambar milik varian yang dihapus ikut disembunyikan; objek di storage tidak disentuh.
        await repos.productImages.softDeleteMediaImages(existing.id, id, ctx.actor);
      }
    });
    return loadProductDetail(this.deps, existing.id);
  }

  private async planVariants(
    product: { id: string; baseSku: string },
    current: VariantWithColor[],
    items: VariantUpsertInput[],
  ) {
    if (items.length < 1) throw new BusinessRuleError("product requires at least one variant");
    if (items.length > MAX_VARIANTS_PER_PRODUCT) {
      throw new BusinessRuleError(`product allows at most ${MAX_VARIANTS_PER_PRODUCT} variants`);
    }
    const baseSku = product.baseSku;
    const byId = new Map(current.map((v) => [v.id, v]));
    const seenIds = items.flatMap((item) => (item.id ? [item.id] : []));
    assertUnique(seenIds, "variant id");
    for (const id of seenIds) {
      if (!byId.has(id)) throw new NotFoundError("variant not found");
    }

    const update: { id: string; patch: VariantPatch; imageMediaIds?: string[] }[] = [];
    const create: {
      data: Parameters<VariantRepository["createMany"]>[0][number];
      initialStock: number;
      imageMediaIds?: string[];
    }[] = [];
    const final: { visibility: "visible" | "hidden" }[] = [];
    const skus: string[] = [];
    const colorIds = new Set<string>();

    for (const [index, item] of items.entries()) {
      if (item.imageMediaIds) assertUnique(item.imageMediaIds, "variant image");
      if (item.colorId) colorIds.add(item.colorId);
      if (item.id) {
        const row = byId.get(item.id);
        if (!row) throw new NotFoundError("variant not found");
        const patch: VariantPatch = {};
        if (item.sku !== undefined && normalizeSku(item.sku) !== row.sku) {
          const sku = normalizeSku(item.sku);
          assertVariantSku(baseSku, sku);
          patch.sku = sku;
        }
        if (item.colorId !== undefined) patch.colorId = item.colorId;
        if (item.visibility !== undefined) patch.visibility = item.visibility;
        if (item.sortOrder !== undefined) patch.sortOrder = item.sortOrder;
        if (
          item.price !== undefined ||
          item.discountPercent !== undefined ||
          item.capitalPrice !== undefined ||
          item.marketplacePrice !== undefined
        ) {
          const pricing = resolvePricing(row, item);
          Object.assign(patch, {
            price: pricing.price,
            compareAtPrice: pricing.compareAtPrice,
            discountPercent: pricing.discountPercent,
            capitalPrice: pricing.capitalPrice,
            marketplacePrice: pricing.marketplacePrice,
          });
        }
        update.push({ id: row.id, patch, imageMediaIds: item.imageMediaIds });
        final.push({ visibility: item.visibility ?? row.visibility });
        skus.push(patch.sku ?? row.sku);
      } else {
        if (item.sku === undefined || item.visibility === undefined) {
          throw new BusinessRuleError("new variant requires sku, price, and visibility");
        }
        const sku = normalizeSku(item.sku);
        assertVariantSku(baseSku, sku);
        const initialStock = item.initialStock ?? 0;
        assertValidInitialStock(initialStock);
        const pricing = resolvePricing(null, item);
        create.push({
          data: {
            id: this.deps.ids.next(),
            productId: product.id,
            sku,
            colorId: item.colorId ?? null,
            price: pricing.price,
            compareAtPrice: pricing.compareAtPrice,
            discountPercent: pricing.discountPercent,
            capitalPrice: pricing.capitalPrice,
            marketplacePrice: pricing.marketplacePrice,
            visibility: item.visibility,
            sortOrder: item.sortOrder ?? index,
          },
          initialStock,
          imageMediaIds: item.imageMediaIds,
        });
        final.push({ visibility: item.visibility });
        skus.push(sku);
      }
    }
    assertNoDuplicateSkus(skus);
    // SKU baru/diubah tidak boleh dipakai varian lain.
    const changed = [
      ...create.map((c) => c.data.sku),
      ...update.flatMap((u) => (u.patch.sku ? [u.patch.sku] : [])),
    ];
    if (changed.length > 0) {
      const clash = await this.deps.variants.findBySkus(changed);
      const own = new Set(current.map((v) => v.id));
      const taken = clash.filter((v) => !own.has(v.id));
      if (taken.length > 0) throw new ConflictError("sku already exists");
    }
    for (const colorId of colorIds) {
      if (!(await this.deps.colors.findById(colorId))) throw new NotFoundError("color not found");
    }
    const keep = new Set(seenIds);
    return {
      update,
      create,
      final,
      remove: current.filter((v) => !keep.has(v.id)).map((v) => v.id),
      imageMediaIds: [
        ...update.flatMap((u) => u.imageMediaIds ?? []),
        ...create.flatMap((c) => c.imageMediaIds ?? []),
      ],
    };
  }
}

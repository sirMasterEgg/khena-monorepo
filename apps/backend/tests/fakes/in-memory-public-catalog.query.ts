import type {
  PublicCatalogQuery,
  PublicCollectionRow,
  PublicDimensionRow,
  PublicProductDetailRow,
  PublicProductListQuery,
  PublicProductLookup,
  PublicProductRow,
  PublicRoomTypeRow,
} from "../../src/application/ports/public-catalog.query";
import type { InMemoryCatalogStore, StoredProduct } from "./in-memory-catalog-store";
import type { InMemoryMediaStore } from "./in-memory-media.repository";

/**
 * Meniru syarat tayang query SQL aslinya (produk published, kategori published, room type aktif,
 * ≥ 1 varian visible aktif). SQL aslinya diuji di integration test.
 */
export class InMemoryPublicCatalogQuery implements PublicCatalogQuery {
  constructor(
    private readonly store: InMemoryCatalogStore,
    private readonly mediaStore: InMemoryMediaStore,
  ) {}

  private mediaKey(id: string | null | undefined): string | null {
    if (!id) return null;
    const media = this.mediaStore.media.find((m) => m.id === id);
    return media && !media.deletedAt && media.status === "ready" ? media.objectKey : null;
  }

  private visibleVariants(productId: string) {
    return this.store.variants
      .filter(
        (v) => v.productId === productId && v.visibility === "visible" && v.deletedBy === null,
      )
      .sort((a, b) => a.sortOrder - b.sortOrder || a.sku.localeCompare(b.sku));
  }

  private stockOf(variantId: string): number {
    return this.store.movements
      .filter((m) => m.variantId === variantId)
      .reduce((sum, m) => sum + m.quantity, 0);
  }

  private publishable(): StoredProduct[] {
    return this.store.products.filter((p) => {
      if (p.status !== "published" || p.deletedBy !== null) return false;
      const category = this.store.categories.find((c) => c.id === p.categoryId);
      if (category?.status !== "published" || category.deletedBy !== null) return false;
      const room = this.store.roomTypes.find((r) => r.id === category.roomTypeId);
      if (!room || room.deletedBy !== null) return false;
      return this.visibleVariants(p.id).length > 0;
    });
  }

  private categoryOf(product: StoredProduct) {
    const category = this.store.categories.find((c) => c.id === product.categoryId);
    if (!category) throw new Error("category missing");
    return { id: category.id, name: category.name, slug: category.slug };
  }

  private roomSlugOf(product: StoredProduct): string | undefined {
    const category = this.store.categories.find((c) => c.id === product.categoryId);
    return this.store.roomTypes.find((r) => r.id === category?.roomTypeId)?.slug;
  }

  /** Id collection published yang memuat varian visible produk. */
  private collectionIdsOf(productId: string): Set<string> {
    const visible = new Set(this.visibleVariants(productId).map((v) => v.id));
    const published = new Set(
      this.store.collections
        .filter((c) => c.status === "published" && c.deletedBy === null)
        .map((c) => c.id),
    );
    return new Set(
      this.store.collectionItems
        .filter(
          (i) => i.deletedBy === null && visible.has(i.variantId) && published.has(i.collectionId),
        )
        .map((i) => i.collectionId),
    );
  }

  private toRow(p: StoredProduct): PublicProductRow {
    const variants = this.visibleVariants(p.id);
    const cheapest = [...variants].sort(
      (a, b) => a.price - b.price || a.sortOrder - b.sortOrder || a.sku.localeCompare(b.sku),
    )[0];
    if (!cheapest) throw new Error("visible variant missing");
    const image = this.store.images
      .filter((i) => i.productId === p.id && i.deletedBy === null)
      .sort(
        (a, b) =>
          Number(a.variantId !== null) - Number(b.variantId !== null) ||
          a.sortOrder - b.sortOrder ||
          a.createdAt.getTime() - b.createdAt.getTime(),
      )[0];
    const stock = Math.max(
      0,
      variants.reduce((sum, v) => sum + this.stockOf(v.id), 0),
    );
    return {
      id: p.id,
      slug: p.slug,
      baseSku: p.baseSku,
      name: p.name,
      category: this.categoryOf(p),
      imageKey: image?.objectKey ?? null,
      imageAlt: image?.altText ?? null,
      price: cheapest.price,
      compareAtPrice: cheapest.compareAtPrice,
      discountPercent: cheapest.discountPercent ?? 0,
      stock,
      inStock: stock > 0,
    };
  }

  async listProducts(query: PublicProductListQuery) {
    const search = query.search?.toLowerCase();
    const collectionIds = query.collectionSlug
      ? new Set(
          this.store.collections.filter((c) => c.slug === query.collectionSlug).map((c) => c.id),
        )
      : null;
    const rows = this.publishable()
      .filter((p) => !search || p.name.toLowerCase().includes(search))
      .filter((p) => !query.roomSlug || this.roomSlugOf(p) === query.roomSlug)
      .filter((p) => !query.categorySlug || this.categoryOf(p).slug === query.categorySlug)
      .filter((p) => {
        if (!collectionIds) return true;
        return [...this.collectionIdsOf(p.id)].some((id) => collectionIds.has(id));
      })
      .filter(
        (p) =>
          !query.colorId || this.visibleVariants(p.id).some((v) => v.colorId === query.colorId),
      )
      .map((p) => ({ row: this.toRow(p), product: p }))
      .filter(({ row }) => query.minPrice === undefined || row.price >= query.minPrice)
      .filter(({ row }) => query.maxPrice === undefined || row.price <= query.maxPrice);
    type Entry = (typeof rows)[number];
    const byName = (a: Entry, b: Entry) =>
      a.row.name.toLowerCase().localeCompare(b.row.name.toLowerCase()) ||
      a.row.id.localeCompare(b.row.id);
    const sorters: Record<PublicProductListQuery["sort"], (a: Entry, b: Entry) => number> = {
      newest: (a, b) =>
        b.product.createdAt.getTime() - a.product.createdAt.getTime() ||
        b.row.id.localeCompare(a.row.id),
      price_asc: (a, b) => a.row.price - b.row.price || a.row.id.localeCompare(b.row.id),
      price_desc: (a, b) => b.row.price - a.row.price || a.row.id.localeCompare(b.row.id),
      name: byName,
      name_desc: (a, b) =>
        b.row.name.toLowerCase().localeCompare(a.row.name.toLowerCase()) ||
        a.row.id.localeCompare(b.row.id),
    };
    rows.sort(sorters[query.sort]);
    const offset = (query.page - 1) * query.limit;
    return {
      items: rows.slice(offset, offset + query.limit).map((r) => r.row),
      total: rows.length,
    };
  }

  async listProductsByIds(ids: string[]): Promise<PublicProductRow[]> {
    const wanted = new Set(ids);
    return this.publishable()
      .filter((p) => wanted.has(p.id))
      .map((p) => this.toRow(p));
  }

  async listRelatedProducts(productId: string, limit: number): Promise<PublicProductRow[]> {
    const origin = this.store.products.find((p) => p.id === productId);
    if (!origin) return [];
    const mine = this.collectionIdsOf(productId);
    const byName = (a: StoredProduct, b: StoredProduct) =>
      a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || a.id.localeCompare(b.id);
    const others = this.publishable().filter((p) => p.id !== productId);
    const fromCollection = others
      .filter((p) => [...this.collectionIdsOf(p.id)].some((id) => mine.has(id)))
      .sort(byName)
      .slice(0, limit);
    const taken = new Set(fromCollection.map((p) => p.id));
    const fromCategory = others
      .filter((p) => p.categoryId === origin.categoryId && !taken.has(p.id))
      .sort(byName)
      .slice(0, limit - fromCollection.length);
    return [...fromCollection, ...fromCategory].map((p) => this.toRow(p));
  }

  async getProduct(lookup: PublicProductLookup): Promise<PublicProductDetailRow | null> {
    const key = { baseSku: "baseSku", slug: "slug", id: "id" }[lookup.by] as
      | "baseSku"
      | "slug"
      | "id";
    const product = this.publishable().find((p) => p[key] === lookup.value);
    if (!product) return null;
    const dimension = (
      width: number | null | undefined,
      depth: number | null | undefined,
      height: number | null | undefined,
      weight: number | null | undefined,
      mediaId: string | null | undefined,
    ): PublicDimensionRow => ({
      width: width ?? null,
      depth: depth ?? null,
      height: height ?? null,
      weight: weight ?? null,
      imageKey: this.mediaKey(mediaId),
    });
    return {
      id: product.id,
      slug: product.slug,
      baseSku: product.baseSku,
      name: product.name,
      description: product.description,
      materials: product.materials,
      category: this.categoryOf(product),
      productDimension: dimension(
        product.widthCm,
        product.depthCm,
        product.heightCm,
        product.weightGrams,
        product.productDimensionMediaId,
      ),
      boxDimension: dimension(
        product.boxWidthCm,
        product.boxDepthCm,
        product.boxHeightCm,
        product.boxWeightGrams,
        product.boxDimensionMediaId,
      ),
      careInstructions: this.store.productCareInstructions
        .filter((l) => l.productId === product.id && l.deletedBy === null)
        .map((l) => this.store.careInstructions.find((c) => c.id === l.careInstructionId))
        .filter((c): c is NonNullable<typeof c> => c !== undefined)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.instruction.localeCompare(b.instruction))
        .map((c) => c.instruction),
      showcaseKeys: this.store.productMedia
        .filter((m) => m.productId === product.id && m.deletedBy === null)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((m) => this.mediaKey(m.mediaId))
        .filter((k): k is string => k !== null),
      variants: this.visibleVariants(product.id).map((v) => {
        const color = v.colorId ? this.store.colors.find((c) => c.id === v.colorId) : undefined;
        return {
          id: v.id,
          sku: v.sku,
          color: color
            ? {
                id: color.id,
                name: color.name,
                hexCode: color.hexCode,
                swatchKey: this.mediaKey(color.swatchMediaId),
              }
            : null,
          price: v.price,
          compareAtPrice: v.compareAtPrice,
          discountPercent: v.discountPercent ?? 0,
          stock: Math.max(0, this.stockOf(v.id)),
        };
      }),
      images: this.store.images
        .filter((i) => i.productId === product.id && i.deletedBy === null)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.getTime() - b.createdAt.getTime())
        .map((i) => ({ objectKey: i.objectKey, altText: i.altText, variantId: i.variantId })),
    };
  }

  async listRoomTypes(query: { roomSlug?: string; page: number; limit: number }) {
    const rooms = this.store.roomTypes
      .filter((r) => r.deletedBy === null && (!query.roomSlug || r.slug === query.roomSlug))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    const offset = (query.page - 1) * query.limit;
    const items: PublicRoomTypeRow[] = rooms.slice(offset, offset + query.limit).map((room) => ({
      id: room.id,
      name: room.name,
      slug: room.slug,
      categories: this.store.categories
        .filter((c) => c.roomTypeId === room.id && c.status === "published" && c.deletedBy === null)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
        .map((c) => ({ id: c.id, name: c.name, slug: c.slug })),
    }));
    return { items, total: rooms.length };
  }

  async countProductsByCategory() {
    const publishable = this.publishable();
    const rooms = this.store.roomTypes.filter((r) => r.deletedBy === null);
    return this.store.categories
      .filter(
        (c) =>
          c.status === "published" &&
          c.deletedBy === null &&
          rooms.some((r) => r.id === c.roomTypeId),
      )
      .map((c) => ({
        slug: c.slug,
        count: publishable.filter((p) => p.categoryId === c.id).length,
      }))
      .sort((a, b) => a.slug.localeCompare(b.slug));
  }

  async listCollections(query: { page: number; limit: number }) {
    const published = this.store.collections
      .filter((c) => c.status === "published" && c.deletedBy === null)
      .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    const offset = (query.page - 1) * query.limit;
    const publishableIds = new Set(this.publishable().map((p) => p.id));
    const items: PublicCollectionRow[] = published
      .slice(offset, offset + query.limit)
      .map((collection) => {
        const variants = this.store.collectionItems
          .filter((i) => i.collectionId === collection.id && i.deletedBy === null)
          .map((i) => this.store.variants.find((v) => v.id === i.variantId))
          .filter(
            (v): v is NonNullable<typeof v> =>
              v !== undefined &&
              v.deletedBy === null &&
              v.visibility === "visible" &&
              publishableIds.has(v.productId),
          );
        return {
          id: collection.id,
          name: collection.name,
          slug: collection.slug,
          coverKey: this.mediaKey(collection.coverMediaId),
          bannerKey: this.mediaKey(collection.bannerMediaId),
          totalProducts: new Set(variants.map((v) => v.productId)).size,
          hasSoldOutProduct: variants.some((v) => this.stockOf(v.id) <= 0),
        };
      });
    return { items, total: published.length };
  }
}

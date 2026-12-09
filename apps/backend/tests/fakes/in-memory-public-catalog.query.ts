import type {
  PublicCatalogQuery,
  PublicProductDetailRow,
  PublicProductListQuery,
  PublicProductRow,
} from "../../src/application/ports/public-catalog.query";
import type { InMemoryCatalogStore, StoredProduct } from "./in-memory-catalog-store";

/**
 * Meniru syarat tayang query SQL aslinya (produk published, kategori published, ≥ 1 varian visible
 * aktif). SQL aslinya diuji di integration test.
 */
export class InMemoryPublicCatalogQuery implements PublicCatalogQuery {
  constructor(private readonly store: InMemoryCatalogStore) {}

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
      return this.visibleVariants(p.id).length > 0;
    });
  }

  private categoryOf(product: StoredProduct) {
    const category = this.store.categories.find((c) => c.id === product.categoryId);
    if (!category) throw new Error("category missing");
    return { id: category.id, name: category.name, slug: category.slug };
  }

  async listProducts(query: PublicProductListQuery) {
    const search = query.search?.toLowerCase();
    const rows = this.publishable()
      .filter((p) => !search || p.name.toLowerCase().includes(search))
      .filter((p) => !query.categorySlug || this.categoryOf(p).slug === query.categorySlug)
      .map((p) => {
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
        const row: PublicProductRow = {
          id: p.id,
          slug: p.slug,
          name: p.name,
          category: this.categoryOf(p),
          imageKey: image?.objectKey ?? null,
          imageAlt: image?.altText ?? null,
          price: cheapest.price,
          compareAtPrice: cheapest.compareAtPrice,
          inStock: variants.some((v) => this.stockOf(v.id) > 0),
        };
        return { row, product: p };
      });
    const sorters = {
      newest: (a: (typeof rows)[number], b: (typeof rows)[number]) =>
        b.product.createdAt.getTime() - a.product.createdAt.getTime() ||
        b.row.id.localeCompare(a.row.id),
      price_asc: (a: (typeof rows)[number], b: (typeof rows)[number]) =>
        a.row.price - b.row.price || a.row.id.localeCompare(b.row.id),
      price_desc: (a: (typeof rows)[number], b: (typeof rows)[number]) =>
        b.row.price - a.row.price || a.row.id.localeCompare(b.row.id),
      name: (a: (typeof rows)[number], b: (typeof rows)[number]) =>
        a.row.name.toLowerCase().localeCompare(b.row.name.toLowerCase()) ||
        a.row.id.localeCompare(b.row.id),
    };
    rows.sort(sorters[query.sort]);
    const offset = (query.page - 1) * query.limit;
    return {
      items: rows.slice(offset, offset + query.limit).map((r) => r.row),
      total: rows.length,
    };
  }

  async getProductBySlug(slug: string): Promise<PublicProductDetailRow | null> {
    const product = this.publishable().find((p) => p.slug === slug);
    if (!product) return null;
    return {
      id: product.id,
      slug: product.slug,
      name: product.name,
      description: product.description,
      materials: product.materials,
      category: this.categoryOf(product),
      weightGrams: product.weightGrams,
      lengthCm: product.lengthCm,
      widthCm: product.widthCm,
      heightCm: product.heightCm,
      variants: this.visibleVariants(product.id).map((v) => {
        const color = v.colorId ? this.store.colors.find((c) => c.id === v.colorId) : undefined;
        return {
          id: v.id,
          sku: v.sku,
          color: color ? { name: color.name, hexCode: color.hexCode } : null,
          price: v.price,
          compareAtPrice: v.compareAtPrice,
          stock: this.stockOf(v.id),
        };
      }),
      images: this.store.images
        .filter((i) => i.productId === product.id && i.deletedBy === null)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.getTime() - b.createdAt.getTime())
        .map((i) => ({ objectKey: i.objectKey, altText: i.altText, variantId: i.variantId })),
    };
  }
}

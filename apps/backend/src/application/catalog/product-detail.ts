import type { ProductWithCategory } from "../../domain/catalog/product";
import type { ProductListRow, ProductRepository } from "../../domain/catalog/product.repository";
import type { StockRepository } from "../../domain/catalog/stock.repository";
import type { VariantWithColor } from "../../domain/catalog/variant";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import { NotFoundError } from "../../domain/shared/errors";

/** Varian untuk admin: lengkap dengan warna dan saldo stok (jumlah ledger). */
export interface VariantView extends VariantWithColor {
  stock: number;
}

export interface ImageView {
  id: string;
  url: string;
  altText: string | null;
  variantId: string | null;
  sortOrder: number;
}

export interface ProductDetail {
  product: ProductWithCategory;
  variants: VariantView[];
  images: ImageView[];
}

export interface ProductListItem extends ProductListRow {
  thumbnailUrl: string | null;
}

/** Menggabungkan varian dengan saldo stoknya. */
export async function withStock(
  stock: StockRepository,
  variants: VariantWithColor[],
): Promise<VariantView[]> {
  const balances = await stock.balances(variants.map((variant) => variant.id));
  return variants.map((variant) => ({ ...variant, stock: balances.get(variant.id) ?? 0 }));
}

/** Detail produk untuk admin (produk + varian bersaldo + gambar). */
export async function loadProductDetail(
  deps: { products: ProductRepository; variants: VariantRepository; stock: StockRepository },
  productId: string,
): Promise<ProductDetail> {
  const product = await deps.products.findById(productId);
  if (!product) throw new NotFoundError("product not found");
  const variants = await withStock(deps.stock, await deps.variants.listByProduct(productId));
  return { product, variants, images: [] };
}

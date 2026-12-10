import type {
  CareInstruction,
  CareInstructionRepository,
} from "../../domain/catalog/care-instruction";
import type { ProductWithCategory } from "../../domain/catalog/product";
import type { ProductListRow, ProductRepository } from "../../domain/catalog/product.repository";
import type { ProductImage } from "../../domain/catalog/product-image";
import type { ProductImageRepository } from "../../domain/catalog/product-image.repository";
import type { StockRepository } from "../../domain/catalog/stock.repository";
import type { VariantWithColor } from "../../domain/catalog/variant";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import type { MediaFile } from "../../domain/media/media";
import type { MediaRepository } from "../../domain/media/media.repository";
import { NotFoundError } from "../../domain/shared/errors";
import type { FileStorage } from "../ports/file-storage.port";

/** Varian untuk admin: lengkap dengan warna dan saldo stok (jumlah ledger). */
export interface VariantView extends VariantWithColor {
  stock: number;
}

export interface ImageView {
  id: string;
  url: string;
  altText: string | null;
  variantId: string | null;
  /** Terisi kalau gambar berasal dari media library. */
  mediaId: string | null;
  sortOrder: number;
}

export interface ProductDetail {
  product: ProductWithCategory;
  variants: VariantView[];
  images: ImageView[];
  productDimensionMedia: MediaFile | null;
  boxDimensionMedia: MediaFile | null;
  /** Showcase produk (media library), urut. */
  showcase: MediaFile[];
  careInstructions: CareInstruction[];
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

export function toImageView(image: ProductImage, storage: FileStorage): ImageView {
  return {
    id: image.id,
    url: storage.publicUrl(image.objectKey),
    altText: image.altText,
    variantId: image.variantId,
    mediaId: image.mediaId,
    sortOrder: image.sortOrder,
  };
}

export interface ProductDetailDeps {
  products: ProductRepository;
  variants: VariantRepository;
  stock: StockRepository;
  productImages: ProductImageRepository;
  media: MediaRepository;
  careInstructions: CareInstructionRepository;
  storage: FileStorage;
}

/** Detail produk untuk admin (produk + varian bersaldo + gambar). */
export async function loadProductDetail(
  deps: ProductDetailDeps,
  productId: string,
): Promise<ProductDetail> {
  const product = await deps.products.findById(productId);
  if (!product) throw new NotFoundError("product not found");
  const variants = await withStock(deps.stock, await deps.variants.listByProduct(productId));
  const images = (await deps.productImages.listByProduct(productId)).map((image) =>
    toImageView(image, deps.storage),
  );
  const find = async (id: string | null) => (id ? deps.media.findById(id) : null);
  const [productDimensionMedia, boxDimensionMedia, showcaseIds, careIds, allCare] =
    await Promise.all([
      find(product.productDimensionMediaId),
      find(product.boxDimensionMediaId),
      deps.products.listMediaIds(productId),
      deps.products.listCareInstructionIds(productId),
      deps.careInstructions.listAll(),
    ]);
  const showcase = (await Promise.all(showcaseIds.map((id) => deps.media.findById(id)))).filter(
    (file): file is MediaFile => file !== null,
  );
  const careInstructions = allCare.filter((care) => careIds.includes(care.id));
  return {
    product,
    variants,
    images,
    productDimensionMedia,
    boxDimensionMedia,
    showcase,
    careInstructions,
  };
}

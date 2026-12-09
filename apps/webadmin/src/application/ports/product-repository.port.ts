import type {
  AdminProductDetailDto,
  AdminProductListItemDto,
  AdminVariantDto,
  ListEnvelope,
  ProductImageDto,
  ProductStatus,
  StockMovementDto,
  VariantVisibility,
} from "@khena/shared";

export interface ProductListQuery {
  page: number;
  limit: number;
  search?: string;
  categoryId?: string;
  status?: ProductStatus;
}

export interface VariantInput {
  sku: string;
  colorId?: string | null;
  price: number;
  compareAtPrice?: number | null;
  visibility: VariantVisibility;
  initialStock?: number;
}

export interface ProductInfoInput {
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
}

export interface CreateProductInput extends ProductInfoInput {
  variants: VariantInput[];
}

export interface VariantPatchInput {
  colorId?: string | null;
  price?: number;
  compareAtPrice?: number | null;
  visibility?: VariantVisibility;
  sortOrder?: number;
}

export interface ImageUploadInput {
  files: File[];
  variantId?: string;
  altText?: string;
}

export interface ProductRepository {
  list(query: ProductListQuery): Promise<ListEnvelope<AdminProductListItemDto>>;
  get(id: string): Promise<AdminProductDetailDto>;
  create(input: CreateProductInput): Promise<AdminProductDetailDto>;
  update(id: string, input: Partial<ProductInfoInput>): Promise<AdminProductDetailDto>;
  remove(id: string): Promise<void>;
  createVariant(productId: string, input: VariantInput): Promise<AdminVariantDto>;
  updateVariant(id: string, input: VariantPatchInput): Promise<AdminVariantDto>;
  removeVariant(id: string): Promise<void>;
  adjustStock(
    variantId: string,
    input: { quantity: number; note: string },
  ): Promise<{ variantId: string; stock: number }>;
  listMovements(
    variantId: string,
    query: { page: number; limit: number },
  ): Promise<ListEnvelope<StockMovementDto>>;
  uploadImages(productId: string, input: ImageUploadInput): Promise<ProductImageDto[]>;
  updateImage(
    id: string,
    input: { altText?: string | null; sortOrder?: number; variantId?: string | null },
  ): Promise<ProductImageDto>;
  removeImage(id: string): Promise<void>;
}

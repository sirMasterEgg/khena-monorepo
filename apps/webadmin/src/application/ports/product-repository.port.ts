import type {
  AdminProductDetailDto,
  AdminProductListItemDto,
  ListEnvelope,
  ProductImportResultDto,
  ProductStatsDto,
  ProductStatus,
  VariantVisibility,
} from "@khena/shared";

export type ProductSortField = "name" | "createdAt" | "status";

export interface ProductListQuery {
  page: number;
  limit: number;
  search?: string;
  categoryId?: string;
  status?: ProductStatus;
  sort?: ProductSortField;
  order?: "asc" | "desc";
}

/** Dimensi (produk atau dus) dalam satuan API: cm bulat dan gram bulat. */
export interface DimensionBody {
  widthCm: number | null;
  depthCm: number | null;
  heightCm: number | null;
  weightGrams: number | null;
  mediaId: string | null;
}

/** Varian pada body POST/PATCH. `id` terisi = ubah, kosong = baru; varian yang hilang dihapus backend. */
export interface VariantBody {
  id?: string;
  sku: string;
  colorId: string | null;
  price: number;
  discountPercent: number | null;
  capitalPrice: number;
  marketplacePrice: number | null;
  visibility: VariantVisibility;
  initialStock: number;
  imageMediaIds: string[];
}

export interface ProductBody {
  name: string;
  baseSku: string;
  categoryId: string;
  status: ProductStatus;
  description: string;
  materials: string | null;
  minStockAlert?: number;
  productDimension: DimensionBody;
  boxDimension: DimensionBody;
  careInstructionIds: string[];
  mediaIds: string[];
  variants: VariantBody[];
}

export interface DuplicateProductBody {
  name: string;
  baseSku: string;
}

export interface CsvFile {
  blob: Blob;
  filename: string;
}

export interface ProductRepository {
  list(query: ProductListQuery): Promise<ListEnvelope<AdminProductListItemDto>>;
  stats(): Promise<ProductStatsDto>;
  get(id: string): Promise<AdminProductDetailDto>;
  create(body: ProductBody): Promise<AdminProductDetailDto>;
  /** PATCH parsial: ubah status saja atau seluruh body (dengan semantik varian). */
  update(id: string, body: Partial<ProductBody>): Promise<AdminProductDetailDto>;
  /** Salinan draft dengan stok 0; SKU varian = base SKU baru + akhiran lama. */
  duplicate(id: string, body: DuplicateProductBody): Promise<AdminProductDetailDto>;
  remove(id: string): Promise<void>;
  exportCsv(): Promise<CsvFile>;
  importCsv(file: File): Promise<ProductImportResultDto>;
}

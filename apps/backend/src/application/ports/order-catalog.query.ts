export interface VariantSearchRow {
  variantId: string;
  sku: string;
  productName: string;
  colorName: string | null;
  price: number;
  stock: number;
  /** Object key gambar pertama produk/varian; URL dibentuk use case lewat FileStorage. */
  imageKey: string | null;
}

/**
 * Read model katalog untuk layar order (order sales, POS, detail order): pencarian varian yang
 * boleh dijual beserta stok, dan gambar varian untuk baris order.
 */
export interface OrderCatalogQuery {
  /** Varian `visible` dari produk `published`; cocok sebagian dengan SKU atau nama produk. */
  searchVariants(search: string | undefined, limit: number): Promise<VariantSearchRow[]>;
  /** variantId → object key gambar (varian lebih dulu, lalu gambar produk). */
  imageKeys(variantIds: string[]): Promise<Map<string, string>>;
  /** variantId → berat kirim per unit (gram): berat dus kalau ada, kalau tidak berat produk. */
  weights(variantIds: string[]): Promise<Map<string, number>>;
}

import type { VariantVisibility } from "@khena/shared";
import type { Actor } from "../shared/actor";
import type { Variant, VariantWithColor } from "./variant";

export interface NewVariant {
  id: string;
  productId: string;
  sku: string;
  colorId: string | null;
  price: number;
  compareAtPrice: number | null;
  discountPercent?: number | null;
  capitalPrice?: number;
  marketplacePrice?: number | null;
  visibility: VariantVisibility;
  sortOrder: number;
}

export interface VariantPatch {
  sku?: string;
  colorId?: string | null;
  price?: number;
  compareAtPrice?: number | null;
  discountPercent?: number | null;
  capitalPrice?: number;
  marketplacePrice?: number | null;
  visibility?: VariantVisibility;
  sortOrder?: number;
}

/** Varian yang boleh dibeli, lengkap dengan data untuk snapshot order dan ongkir. */
export interface PurchasableVariant {
  variantId: string;
  productId: string;
  categoryId: string;
  sku: string;
  productName: string;
  colorName: string | null;
  price: number;
  /** HPP varian saat ini (snapshot ke order_items.unit_cost untuk order offline). */
  capitalPrice: number;
  /** Berat kirim per unit: berat dus kalau ada, kalau tidak berat produk. */
  weightGrams: number;
}

/** Semua query baca hanya mengembalikan baris yang belum di-soft delete. */
export interface VariantRepository {
  /** Varian aktif produk, urut sortOrder lalu sku, lengkap dengan warna. */
  listByProduct(productId: string): Promise<VariantWithColor[]>;
  findById(id: string): Promise<VariantWithColor | null>;
  findBySkus(skus: string[]): Promise<Variant[]>;
  /** Subset `ids` yang masih varian aktif (varian dan produknya belum di-soft delete). */
  findActiveByIds(ids: string[]): Promise<Variant[]>;
  /**
   * Varian aktif `visible` dari produk aktif `published` dengan kategori tidak terhapus. SKU yang
   * tidak memenuhi syarat tidak dikembalikan.
   */
  findPurchasableBySkus(skus: string[]): Promise<PurchasableVariant[]>;
  /**
   * Varian aktif apa pun statusnya (hidden/draft pun boleh): untuk pencatatan penjualan
   * marketplace, di mana barang sudah terjual di luar sistem.
   */
  findSellableBySkus(skus: string[]): Promise<PurchasableVariant[]>;
  createMany(data: NewVariant[], actor: Actor): Promise<Variant[]>;
  update(id: string, patch: VariantPatch, actor: Actor): Promise<Variant>;
  softDelete(id: string, actor: Actor): Promise<void>;
  softDeleteByProduct(productId: string, actor: Actor): Promise<void>;
  /**
   * `select ... for update` berurut id supaya dua transaksi yang mengunci varian yang sama
   * tidak saling menunggu dalam urutan berbeda (deadlock). Dipakai penyesuaian stok dan checkout.
   */
  lockForUpdate(ids: string[]): Promise<Variant[]>;
}

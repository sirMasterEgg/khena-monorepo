import type { StockMovementReason } from "@khena/shared";
import type { StockAlertInfo } from "../notification/stock-alert";
import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type { StockMovement } from "./stock";

export interface NewStockMovement {
  id: string;
  variantId: string;
  /** Positif = masuk, negatif = keluar. */
  quantity: number;
  reason: StockMovementReason;
  referenceId: string | null;
  note: string | null;
  /**
   * Harga modal per unit. Kosong (undefined) = repository mengisi `capital_price` varian saat itu
   * (aturan 13 §1.1); PO yang diterima mengisi `unit_cost` item PO.
   */
  unitCost?: number | null;
}

/**
 * Ledger stok: APPEND-ONLY (00 §5.3). Sengaja tanpa method update/delete; koreksi = baris baru
 * dengan quantity berlawanan.
 */
export interface StockRepository {
  append(entries: NewStockMovement[], actor: Actor): Promise<void>;
  /** Saldo per varian (`coalesce(sum(quantity), 0)`). Varian tanpa baris ledger bernilai 0. */
  balances(variantIds: string[]): Promise<Map<string, number>>;
  /**
   * Data untuk notifikasi stok. Varian/produk yang sudah di-soft delete tetap dibaca, supaya mutasi
   * pembatalan atas varian terhapus tetap terbaca.
   */
  alertInfo(variantIds: string[]): Promise<Map<string, StockAlertInfo>>;
  /** Urut kronologis (lama → baru), dengan `balanceAfter` kumulatif. */
  listByVariant(variantId: string, query: PageQuery): Promise<Paginated<StockMovement>>;
}

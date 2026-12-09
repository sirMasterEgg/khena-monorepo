import type { StockMovementReason } from "@khena/shared";
import { BusinessRuleError } from "../shared/errors";

export const MAX_ADJUSTMENT = 100_000;

export interface StockMovement {
  id: string;
  variantId: string;
  quantity: number;
  reason: StockMovementReason;
  referenceId: string | null;
  note: string | null;
  /** Saldo setelah baris ini (jumlah kumulatif ledger sampai baris ini). */
  balanceAfter: number;
  createdAt: Date;
  createdBy: string;
}

/** Penyesuaian manual: integer, bukan 0, |q| ≤ 100.000. */
export function assertValidAdjustment(quantity: number): void {
  if (!Number.isInteger(quantity) || quantity === 0 || Math.abs(quantity) > MAX_ADJUSTMENT) {
    throw new BusinessRuleError("invalid quantity");
  }
}

/** Stok awal varian: integer 0..100.000 (0 = tanpa baris ledger). */
export function assertValidInitialStock(quantity: number): void {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_ADJUSTMENT) {
    throw new BusinessRuleError("invalid quantity");
  }
}

/** Stok tidak boleh negatif setelah perubahan. */
export function assertSufficientStock(sku: string, currentStock: number, delta: number): void {
  if (currentStock + delta < 0) throw new BusinessRuleError(`insufficient stock for ${sku}`);
}

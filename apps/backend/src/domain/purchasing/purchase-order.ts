import type { PurchaseOrderStatus } from "@khena/shared";
import type { AuditInfo } from "../shared/audit";
import { BusinessRuleError, ConflictError } from "../shared/errors";

export const MAX_PO_QUANTITY = 100_000;
export const MAX_UNIT_COST = 1_000_000_000;
export const PO_INVOICE_PREFIX = "PO";

export interface PurchaseOrderItem {
  id: string;
  purchaseOrderId: string;
  variantId: string;
  sku: string;
  productName: string;
  colorName: string | null;
  quantity: number;
  unitCost: number;
}

export interface PurchaseOrder extends AuditInfo {
  id: string;
  supplierId: string;
  supplierName: string;
  invoiceNumber: string;
  /** "YYYY-MM-DD". */
  orderDate: string;
  expectedDeliveryDate: string | null;
  totalAmount: number;
  note: string | null;
  status: PurchaseOrderStatus;
  receivedAt: Date | null;
}

export interface PurchaseOrderWithItems extends PurchaseOrder {
  items: PurchaseOrderItem[];
}

export interface PurchaseOrderLineInput {
  variantId: string;
  quantity: number;
  unitCost: number;
}

/** Transisi status yang diizinkan; received dan cancelled terminal. */
export const PO_TRANSITIONS: Record<PurchaseOrderStatus, readonly PurchaseOrderStatus[]> = {
  draft: ["ordered", "cancelled"],
  ordered: ["received", "cancelled"],
  received: [],
  cancelled: [],
};

/** Status yang isinya (supplier, tanggal, item, catatan) masih boleh diubah. */
export const PO_EDITABLE_STATUSES: readonly PurchaseOrderStatus[] = ["draft", "ordered"];

export function assertCanTransition(from: PurchaseOrderStatus, to: PurchaseOrderStatus): void {
  if (!PO_TRANSITIONS[from].includes(to)) throw new BusinessRuleError("invalid status transition");
}

export function assertEditable(status: PurchaseOrderStatus): void {
  if (!PO_EDITABLE_STATUSES.includes(status)) {
    throw new BusinessRuleError("purchase order can no longer be edited");
  }
}

/** PO yang sudah diterima sudah menambah stok, jadi tidak boleh dihapus. */
export function assertCanDelete(status: PurchaseOrderStatus): void {
  if (status === "received") {
    throw new ConflictError("received purchase order cannot be deleted");
  }
}

/**
 * Validasi bentuk item. `allowEmpty` hanya untuk draft. Urutan error: kosong → duplikat → tiap
 * item (jumlah lalu harga).
 */
export function assertValidLines(
  lines: readonly PurchaseOrderLineInput[],
  options: { allowEmpty?: boolean } = {},
): void {
  if (lines.length === 0) {
    if (options.allowEmpty) return;
    throw new BusinessRuleError("products must not be empty");
  }
  const ids = lines.map((line) => line.variantId);
  if (new Set(ids).size !== ids.length) throw new BusinessRuleError("duplicate product in items");
  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > MAX_PO_QUANTITY) {
      throw new BusinessRuleError("invalid quantity");
    }
    if (!Number.isInteger(line.unitCost) || line.unitCost < 0 || line.unitCost > MAX_UNIT_COST) {
      throw new BusinessRuleError("invalid unit cost");
    }
  }
}

/** Total dihitung backend: Σ quantity × unitCost. */
export function calculateTotalAmount(lines: readonly PurchaseOrderLineInput[]): number {
  return lines.reduce((sum, line) => sum + line.quantity * line.unitCost, 0);
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Tanggal kalender nyata `YYYY-MM-DD` (menolak 2026-02-30). */
export function assertValidDate(value: string): void {
  const match = DATE_PATTERN.exec(value);
  const year = Number(match?.[1]);
  const month = Number(match?.[2]);
  const day = Number(match?.[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    !match ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new BusinessRuleError("invalid date");
  }
}

/** Estimasi kedatangan tidak boleh sebelum tanggal pesan (string ISO sebanding secara leksikal). */
export function assertDeliveryDate(orderDate: string, expectedDeliveryDate: string | null): void {
  assertValidDate(orderDate);
  if (expectedDeliveryDate === null) return;
  assertValidDate(expectedDeliveryDate);
  if (expectedDeliveryDate < orderDate) {
    throw new BusinessRuleError("expected delivery date must not be before order date");
  }
}

/** Periode nomor PO dari tanggal pesan: "2026-12-05" → "202612". */
export function poInvoicePeriod(orderDate: string): string {
  return `${orderDate.slice(0, 4)}${orderDate.slice(5, 7)}`;
}

/** "PO-202612-0001". */
export function buildPoInvoiceNumber(orderDate: string, n: number): string {
  return `${PO_INVOICE_PREFIX}-${poInvoicePeriod(orderDate)}-${String(n).padStart(4, "0")}`;
}

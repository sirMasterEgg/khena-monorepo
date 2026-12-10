import type { PurchaseOrderDto, PurchaseOrderListItemDto } from "@khena/shared";
import type { PurchaseOrderWithItems } from "../../../../domain/purchasing/purchase-order";
import type { PurchaseOrderListRow } from "../../../../domain/purchasing/purchase-order.repository";

export function toPurchaseOrderDto(order: PurchaseOrderWithItems): PurchaseOrderDto {
  return {
    id: order.id,
    invoiceNumber: order.invoiceNumber,
    supplierId: order.supplierId,
    supplierName: order.supplierName,
    orderDate: order.orderDate,
    expectedDeliveryDate: order.expectedDeliveryDate,
    status: order.status,
    totalAmount: order.totalAmount,
    note: order.note,
    receivedAt: order.receivedAt?.toISOString() ?? null,
    products: order.items.map((item) => ({
      variantId: item.variantId,
      sku: item.sku,
      productName: item.productName,
      colorName: item.colorName,
      quantity: item.quantity,
      unitCost: item.unitCost,
      subtotal: item.quantity * item.unitCost,
    })),
    createdAt: order.createdAt.toISOString(),
    createdBy: order.createdBy,
    updatedAt: order.updatedAt.toISOString(),
    updatedBy: order.updatedBy,
  };
}

export function toPurchaseOrderListItemDto(row: PurchaseOrderListRow): PurchaseOrderListItemDto {
  return {
    id: row.id,
    invoiceNumber: row.invoiceNumber,
    supplierId: row.supplierId,
    supplierName: row.supplierName,
    orderDate: row.orderDate,
    expectedDeliveryDate: row.expectedDeliveryDate,
    totalItems: row.totalItems,
    totalAmount: row.totalAmount,
    status: row.status,
  };
}

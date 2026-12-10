import type {
  AdminOrderDetailDto,
  AdminOrderItemDto,
  AdminOrderListItemDto,
  MyOrderDetailDto,
  MyOrderSummaryDto,
  OrderItemDto,
  ShippingAddressDto,
  TrackOrderDto,
} from "@khena/shared";
import type { Order, OrderItem, OrderWithItems } from "../../domain/order/order";
import type { OrderListRow } from "../../domain/order/order.repository";

export function toOrderItemDto(item: OrderItem): OrderItemDto {
  return {
    id: item.id,
    sku: item.sku,
    productName: item.productName,
    colorName: item.colorName,
    unitPrice: item.unitPrice,
    quantity: item.quantity,
    lineTotal: item.lineTotal,
  };
}

export function toShippingAddressDto(order: Order): ShippingAddressDto {
  return {
    recipientName: order.buyerName,
    // Order offline tidak punya alamat kirim: dikirim sebagai string kosong.
    phone: order.buyerPhone ?? "",
    address: order.shippingAddress ?? "",
    city: order.shippingCity ?? "",
    province: order.shippingProvince ?? "",
    postalCode: order.shippingPostalCode ?? "",
    notes: order.deliveryNotes,
  };
}

/** Link bayar ulang hanya selama order masih pending + unpaid dan belum kedaluwarsa. */
export function paymentUrlFor(order: Order, now: Date): string | null {
  if (order.status !== "pending" || order.paymentStatus !== "unpaid") return null;
  if (!order.paymentUrl || !order.paymentExpiresAt || order.paymentExpiresAt <= now) return null;
  return order.paymentUrl;
}

/** Tanpa alamat dan telepon: aman untuk publik (guest via token). */
export function toTrackOrderDto(order: OrderWithItems, now: Date): TrackOrderDto {
  return {
    invoiceNumber: order.invoiceNumber,
    orderDate: order.orderDate.toISOString(),
    status: order.status,
    paymentStatus: order.paymentStatus,
    subtotal: order.subtotal,
    shippingAmount: order.shippingAmount,
    discountAmount: order.discountAmount,
    total: order.total,
    trackingNumber: order.trackingNumber,
    paidAt: order.paidAt?.toISOString() ?? null,
    paymentUrl: paymentUrlFor(order, now),
    items: order.items.map(toOrderItemDto),
  };
}

export function toMyOrderDetailDto(order: OrderWithItems, now: Date): MyOrderDetailDto {
  return { ...toTrackOrderDto(order, now), shipping: toShippingAddressDto(order) };
}

export function toMyOrderSummaryDto(row: OrderListRow): MyOrderSummaryDto {
  return {
    invoiceNumber: row.order.invoiceNumber,
    orderDate: row.order.orderDate.toISOString(),
    status: row.order.status,
    paymentStatus: row.order.paymentStatus,
    total: row.order.total,
    itemCount: row.itemCount,
  };
}

export function toAdminOrderListItemDto(row: OrderListRow): AdminOrderListItemDto {
  const { order } = row;
  return {
    id: order.id,
    invoiceNumber: order.invoiceNumber,
    orderDate: order.orderDate.toISOString(),
    channel: order.channel,
    status: order.status,
    paymentStatus: order.paymentStatus,
    buyerName: order.buyerName,
    buyerEmail: order.buyerEmail,
    total: order.total,
    itemCount: row.itemCount,
    isGuest: order.userId === null,
    marketplaceName: order.marketplaceName,
    deliveryDate: order.deliveryDate,
  };
}

export function toAdminOrderItemDto(item: OrderItem, imageUrl: string | null): AdminOrderItemDto {
  return {
    ...toOrderItemDto(item),
    variantId: item.variantId,
    imageUrl,
    isPacked: item.isPacked,
    unitCost: item.unitCost,
  };
}

/** `imageUrls`: variantId → URL gambar (kosong = tanpa gambar). */
export function toAdminOrderDetailDto(
  order: OrderWithItems,
  imageUrls: ReadonlyMap<string, string> = new Map(),
): AdminOrderDetailDto {
  return {
    id: order.id,
    invoiceNumber: order.invoiceNumber,
    orderDate: order.orderDate.toISOString(),
    channel: order.channel,
    status: order.status,
    paymentStatus: order.paymentStatus,
    buyer: {
      name: order.buyerName,
      email: order.buyerEmail,
      phone: order.buyerPhone,
      userId: order.userId,
    },
    shipping: toShippingAddressDto(order),
    courierCode: order.courierCode,
    courierService: order.courierService,
    trackingNumber: order.trackingNumber,
    subtotal: order.subtotal,
    shippingAmount: order.shippingAmount,
    discountCode: order.discountCode,
    discountAmount: order.discountAmount,
    total: order.total,
    paymentType: order.paymentType,
    paymentExpiresAt: order.paymentExpiresAt?.toISOString() ?? null,
    paidAt: order.paidAt?.toISOString() ?? null,
    cancelledAt: order.cancelledAt?.toISOString() ?? null,
    cancelReason: order.cancelReason,
    adminNote: order.adminNote,
    paymentMethod: order.paymentMethod,
    cashierName: order.cashierName,
    note: order.note,
    marketplaceName: order.marketplaceName,
    deliveryDate: order.deliveryDate,
    deliveryTimeSlot: order.deliveryTimeSlot,
    items: order.items.map((item) =>
      toAdminOrderItemDto(item, imageUrls.get(item.variantId) ?? null),
    ),
    createdAt: order.createdAt.toISOString(),
    createdBy: order.createdBy,
    updatedAt: order.updatedAt.toISOString(),
    updatedBy: order.updatedBy,
  };
}

import {
  DELIVERY_TIME_SLOTS,
  ORDER_CHANNELS,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
} from "@khena/shared";
import { type TSchema, t } from "elysia";
import { literalUnion } from "../../schemas/common";

const nullable = <T extends TSchema>(schema: T) => t.Union([schema, t.Null()]);

export const orderChannelSchema = literalUnion(ORDER_CHANNELS);
export const orderStatusSchema = literalUnion(ORDER_STATUSES);
export const paymentStatusSchema = literalUnion(PAYMENT_STATUSES);

const checkoutItem = t.Object({
  sku: t.String({ minLength: 1, maxLength: 64 }),
  quantity: t.Integer({ minimum: 1, maximum: 99 }),
});

export const checkoutBody = t.Object({
  name: t.String({ minLength: 2, maxLength: 255 }),
  email: t.String({ format: "email", maxLength: 320 }),
  phone: t.String({ maxLength: 20, pattern: "^\\+?[0-9\\s-]{8,20}$" }),
  address: t.String({ minLength: 5, maxLength: 500 }),
  city: t.String({ minLength: 2, maxLength: 100 }),
  province: t.String({ minLength: 2, maxLength: 100 }),
  postalCode: t.String({ pattern: "^[0-9]{5}$" }),
  deliveryNotes: t.Optional(t.String({ maxLength: 500 })),
  promoCode: t.Optional(t.String({ minLength: 1, maxLength: 50 })),
  items: t.Array(checkoutItem, { minItems: 1, maxItems: 20 }),
});

export const shippingQuoteBody = t.Object({
  postalCode: t.String({ pattern: "^[0-9]{5}$" }),
  items: t.Array(checkoutItem, { minItems: 1, maxItems: 20 }),
});

export const shippingQuoteSchema = t.Object({
  shippingCost: t.Number(),
  courierCode: t.String(),
  courierService: t.String(),
});

export const checkoutResultSchema = t.Object({
  orderId: t.String(),
  invoiceNumber: t.String(),
  subtotal: t.Number(),
  shippingAmount: t.Number(),
  discountAmount: t.Number(),
  total: t.Number(),
  paymentStatus: paymentStatusSchema,
  redirectUrl: t.String(),
  trackingToken: t.String(),
  paymentExpiresAt: t.String(),
});

const orderItemSchema = t.Object({
  id: t.String(),
  sku: t.String(),
  productName: t.String(),
  colorName: nullable(t.String()),
  unitPrice: t.Number(),
  quantity: t.Number(),
  lineTotal: t.Number(),
});

const shippingAddressSchema = t.Object({
  recipientName: t.String(),
  phone: t.String(),
  address: t.String(),
  city: t.String(),
  province: t.String(),
  postalCode: t.String(),
  notes: nullable(t.String()),
});

const trackFields = {
  invoiceNumber: t.String(),
  orderDate: t.String(),
  status: orderStatusSchema,
  paymentStatus: paymentStatusSchema,
  subtotal: t.Number(),
  shippingAmount: t.Number(),
  discountAmount: t.Number(),
  total: t.Number(),
  trackingNumber: nullable(t.String()),
  paidAt: nullable(t.String()),
  paymentUrl: nullable(t.String()),
  items: t.Array(orderItemSchema),
};

export const trackOrderSchema = t.Object(trackFields);
export const myOrderDetailSchema = t.Object({ ...trackFields, shipping: shippingAddressSchema });
export const myOrderSummarySchema = t.Object({
  invoiceNumber: t.String(),
  orderDate: t.String(),
  status: orderStatusSchema,
  paymentStatus: paymentStatusSchema,
  total: t.Number(),
  itemCount: t.Number(),
});

export const adminOrderListItemSchema = t.Object({
  id: t.String(),
  invoiceNumber: t.String(),
  orderDate: t.String(),
  channel: orderChannelSchema,
  status: orderStatusSchema,
  paymentStatus: paymentStatusSchema,
  buyerName: t.String(),
  buyerEmail: nullable(t.String()),
  total: t.Number(),
  itemCount: t.Number(),
  isGuest: t.Boolean(),
});

export const adminOrderDetailSchema = t.Object({
  id: t.String(),
  invoiceNumber: t.String(),
  orderDate: t.String(),
  channel: orderChannelSchema,
  status: orderStatusSchema,
  paymentStatus: paymentStatusSchema,
  buyer: t.Object({
    name: t.String(),
    email: nullable(t.String()),
    phone: nullable(t.String()),
    userId: nullable(t.String()),
  }),
  shipping: shippingAddressSchema,
  courierCode: nullable(t.String()),
  courierService: nullable(t.String()),
  trackingNumber: nullable(t.String()),
  subtotal: t.Number(),
  shippingAmount: t.Number(),
  discountCode: nullable(t.String()),
  discountAmount: t.Number(),
  total: t.Number(),
  paymentType: nullable(t.String()),
  paymentExpiresAt: nullable(t.String()),
  paidAt: nullable(t.String()),
  cancelledAt: nullable(t.String()),
  cancelReason: nullable(t.String()),
  adminNote: nullable(t.String()),
  paymentMethod: nullable(literalUnion(PAYMENT_METHODS)),
  cashierName: nullable(t.String()),
  note: nullable(t.String()),
  marketplaceName: nullable(t.String()),
  deliveryDate: nullable(t.String()),
  deliveryTimeSlot: nullable(literalUnion(DELIVERY_TIME_SLOTS)),
  items: t.Array(orderItemSchema),
  createdAt: t.String(),
  createdBy: t.String(),
  updatedAt: t.String(),
  updatedBy: t.String(),
});

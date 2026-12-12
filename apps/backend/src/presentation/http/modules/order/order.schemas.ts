import {
  CHECKOUT_PHONE_PATTERN,
  DELIVERY_TIME_SLOTS,
  ORDER_CHANNELS,
  ORDER_SORTS,
  ORDER_STATUS_FILTERS,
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
  phone: t.String({ maxLength: 20, pattern: CHECKOUT_PHONE_PATTERN }),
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

const adminOrderItemSchema = t.Object({
  id: t.String(),
  sku: t.String(),
  productName: t.String(),
  colorName: nullable(t.String()),
  unitPrice: t.Number(),
  quantity: t.Number(),
  lineTotal: t.Number(),
  variantId: t.String(),
  imageUrl: nullable(t.String()),
  isPacked: nullable(t.Boolean()),
  unitCost: nullable(t.Number()),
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
  marketplaceName: nullable(t.String()),
  deliveryDate: nullable(t.String()),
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
  items: t.Array(adminOrderItemSchema),
  createdAt: t.String(),
  createdBy: t.String(),
  updatedAt: t.String(),
  updatedBy: t.String(),
});

export const orderStatusFilterSchema = literalUnion(ORDER_STATUS_FILTERS);
export const orderSortSchema = literalUnion(ORDER_SORTS);
export const paymentMethodSchema = literalUnion(PAYMENT_METHODS);
export const deliveryTimeSlotSchema = literalUnion(DELIVERY_TIME_SLOTS);

const day = t.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" });

export const adminOrderStatsSchema = t.Object({
  totalRevenue: t.Number(),
  totalOrders: t.Number(),
  averageOrderValue: t.Number(),
  awaitingFulfillment: t.Number(),
  total: t.Object({
    allOrders: t.Number(),
    awaitingFulfillment: t.Number(),
    pending: t.Number(),
    processing: t.Number(),
    shipped: t.Number(),
    completed: t.Number(),
    cancelled: t.Number(),
  }),
});

export const createManualOrderBody = t.Object({
  customerId: t.String({ format: "uuid" }),
  orderDate: day,
  items: t.Array(checkoutItem, { minItems: 1, maxItems: 20 }),
  shipping: t.Optional(
    t.Object({
      address: t.String({ minLength: 5, maxLength: 500 }),
      city: t.String({ minLength: 2, maxLength: 100 }),
      province: t.String({ minLength: 2, maxLength: 100 }),
      postalCode: t.String({ pattern: "^[0-9]{5}$" }),
    }),
  ),
  shippingAmount: t.Optional(t.Integer({ minimum: 0, maximum: 100_000_000 })),
  paymentMethod: paymentMethodSchema,
  deliveryDate: t.Optional(day),
  deliveryTimeSlot: t.Optional(deliveryTimeSlotSchema),
  deliveryNotes: t.Optional(t.String({ maxLength: 500 })),
  note: t.Optional(t.String({ maxLength: 2000 })),
  promoCode: t.Optional(t.String({ minLength: 1, maxLength: 50 })),
});

export const updateOrderDetailsBody = t.Object({
  deliveryDate: t.Optional(nullable(day)),
  deliveryTimeSlot: t.Optional(nullable(deliveryTimeSlotSchema)),
  deliveryNotes: t.Optional(nullable(t.String({ maxLength: 500 }))),
  note: t.Optional(nullable(t.String({ maxLength: 2000 }))),
  adminNote: t.Optional(nullable(t.String({ maxLength: 1000 }))),
});

export const markPackedBody = t.Object({
  itemId: t.String({ format: "uuid" }),
  isPacked: t.Boolean(),
});

const companySchema = t.Object({
  name: t.String(),
  address: t.String(),
  phone: t.String(),
  email: t.String(),
  zipCode: t.String(),
});

export const orderInvoiceSchema = t.Object({
  invoiceNumber: t.String(),
  orderDate: t.String(),
  status: orderStatusSchema,
  paymentStatus: paymentStatusSchema,
  paymentMethod: nullable(paymentMethodSchema),
  company: companySchema,
  customer: t.Object({
    name: t.String(),
    email: nullable(t.String()),
    phone: nullable(t.String()),
  }),
  shipping: nullable(
    t.Object({
      address: t.String(),
      city: t.String(),
      province: t.String(),
      postalCode: t.String(),
    }),
  ),
  items: t.Array(
    t.Object({
      sku: t.String(),
      name: t.String(),
      quantity: t.Number(),
      unitPrice: t.Number(),
      lineTotal: t.Number(),
    }),
  ),
  subtotal: t.Number(),
  shippingAmount: t.Number(),
  discountCode: nullable(t.String()),
  discountAmount: t.Number(),
  total: t.Number(),
  deliveryNotes: nullable(t.String()),
});

export const orderShippingLabelSchema = t.Object({
  invoiceNumber: t.String(),
  orderDate: t.String(),
  sender: companySchema,
  recipient: t.Object({
    name: t.String(),
    phone: nullable(t.String()),
    address: nullable(t.String()),
    city: nullable(t.String()),
    province: nullable(t.String()),
    postalCode: nullable(t.String()),
  }),
  courierCode: nullable(t.String()),
  courierService: nullable(t.String()),
  trackingNumber: nullable(t.String()),
  deliveryNotes: nullable(t.String()),
  items: t.Array(t.Object({ sku: t.String(), name: t.String(), quantity: t.Number() })),
  totalItems: t.Number(),
  totalWeightGram: t.Number(),
});

export const variantSearchItemSchema = t.Object({
  variantId: t.String(),
  sku: t.String(),
  name: t.String(),
  price: t.Number(),
  stock: t.Number(),
  imageUrl: nullable(t.String()),
});

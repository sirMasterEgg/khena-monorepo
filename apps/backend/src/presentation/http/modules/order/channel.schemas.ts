import { type TSchema, t } from "elysia";
import { orderStatusSchema, paymentMethodSchema } from "./order.schemas";

const nullable = <T extends TSchema>(schema: T) => t.Union([schema, t.Null()]);

// ----- POS -----

export const createPosOrderBody = t.Object({
  customerId: t.Optional(t.String({ format: "uuid" })),
  items: t.Array(
    t.Object({
      sku: t.String({ minLength: 1, maxLength: 64 }),
      quantity: t.Integer({ minimum: 1, maximum: 99 }),
    }),
    { minItems: 1, maxItems: 20 },
  ),
  paymentMethod: paymentMethodSchema,
  cashierName: t.Optional(t.String({ minLength: 1, maxLength: 255 })),
  note: t.Optional(t.String({ maxLength: 2000 })),
  promoCode: t.Optional(t.String({ minLength: 1, maxLength: 50 })),
});

export const posOrderSchema = t.Object({
  id: t.String(),
  invoiceNumber: t.String(),
  orderDate: t.String(),
  customer: nullable(t.Object({ id: t.String(), name: t.String() })),
  paymentMethod: paymentMethodSchema,
  cashierName: t.String(),
  subtotal: t.Number(),
  discountCode: nullable(t.String()),
  discountAmount: t.Number(),
  total: t.Number(),
  items: t.Array(
    t.Object({
      sku: t.String(),
      name: t.String(),
      quantity: t.Number(),
      unitPrice: t.Number(),
      lineTotal: t.Number(),
    }),
  ),
});

// ----- Delivery -----

export const deliveryStatsSchema = t.Object({ thisWeek: t.Number(), overdue: t.Number() });

export const deliveryItemFields = {
  id: t.String(),
  invoiceNumber: t.String(),
  status: orderStatusSchema,
  customer: t.Object({
    id: nullable(t.String()),
    name: t.String(),
    phone: nullable(t.String()),
  }),
  shippingDetail: t.Object({
    address: nullable(t.String()),
    city: nullable(t.String()),
    province: nullable(t.String()),
    zipCode: nullable(t.String()),
    timeSlot: nullable(t.String()),
    notes: nullable(t.String()),
    trackingNumber: nullable(t.String()),
  }),
};

export const deliveryDaySchema = t.Object({
  date: t.String(),
  dayName: t.String(),
  deliveries: t.Array(t.Object(deliveryItemFields)),
});

export const overdueDeliverySchema = t.Object({
  ...deliveryItemFields,
  deliveryDate: t.String(),
  daysOverdue: t.Number(),
});

// ----- Marketplace -----

export const logMarketplaceOrderBody = t.Object({
  marketplace: t.String({ minLength: 1, maxLength: 50 }),
  date: t.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" }),
  orderId: t.String({ minLength: 1, maxLength: 30 }),
  buyerName: t.String({ minLength: 1, maxLength: 255 }),
  items: t.Array(
    t.Object({
      variantSku: t.String({ minLength: 1, maxLength: 64 }),
      quantity: t.Integer({ minimum: 1, maximum: 9999 }),
      revenue: t.Integer({ minimum: 0, maximum: 10_000_000_000 }),
    }),
    { minItems: 1, maxItems: 50 },
  ),
});

export const marketplaceOrderSchema = t.Object({
  id: t.String(),
  marketplace: t.String(),
  orderId: t.String(),
  buyerName: t.String(),
  orderDate: t.String(),
  total: t.Number(),
  items: t.Array(
    t.Object({
      sku: t.String(),
      name: t.String(),
      quantity: t.Number(),
      unitPrice: t.Number(),
      revenue: t.Number(),
    }),
  ),
});

export const marketplaceStatsSchema = t.Object({
  totalRevenue: t.Number(),
  totalOrders: t.Number(),
  uniqueSkus: t.Number(),
  channels: t.Array(
    t.Object({
      marketplace: t.String(),
      revenue: t.Number(),
      orders: t.Number(),
      skus: t.Number(),
    }),
  ),
});

export const marketplaceImportResultSchema = t.Object({
  total: t.Number(),
  successCount: t.Number(),
  failedCount: t.Number(),
  results: t.Array(
    t.Object({
      row: t.Number(),
      orderId: t.String(),
      variantSku: t.String(),
      status: t.Union([t.Literal("success"), t.Literal("failed")]),
      error: t.Optional(t.String()),
    }),
  ),
});

import { DASHBOARD_GROUPS, ORDER_CHANNELS } from "@khena/shared";
import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { adminSessionPlugin } from "../../plugins/admin-session.plugin";
import { contextOf } from "../../request-state";
import { runAction } from "../../run-action";
import { dataEnvelope, errorResponses, literalUnion } from "../../schemas/common";
import { orderStatusSchema } from "../order/order.schemas";

const datePattern = "^\\d{4}-\\d{2}-\\d{2}$";

// Nama query param snake_case mengikuti kontrak lama (modul lain memakai camelCase).
const dashboardQuery = t.Object({
  start_date: t.Optional(t.String({ pattern: datePattern })),
  end_date: t.Optional(t.String({ pattern: datePattern })),
  group_by: t.Optional(literalUnion(DASHBOARD_GROUPS)),
});

const pendingQuery = t.Object({
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 50, default: 5 })),
});

const channelSchema = literalUnion(ORDER_CHANNELS);

const orderRowFields = {
  id: t.String(),
  invoiceNumber: t.String(),
  orderDate: t.String(),
  customerName: t.Nullable(t.String()),
  total: t.Integer(),
  status: orderStatusSchema,
};
const recentOrderSchema = t.Object({ ...orderRowFields, createdVia: channelSchema });
const pendingOrderSchema = t.Object(orderRowFields);

const stockItemSchema = t.Object({
  detailProductId: t.String(),
  sku: t.String(),
  productName: t.String(),
  quantity: t.Integer(),
  minStockAlert: t.Nullable(t.Integer()),
  imageUrl: t.Nullable(t.String()),
});

const dashboardSchema = t.Object({
  period: t.Object({
    startDate: t.String(),
    endDate: t.String(),
    groupBy: literalUnion(DASHBOARD_GROUPS),
  }),
  totalRevenue: t.Integer(),
  totalOrders: t.Integer(),
  totalNewCustomers: t.Integer(),
  totalContactMessages: t.Integer(),
  salesOverview: t.Array(
    t.Object({ period: t.String(), revenue: t.Integer(), orders: t.Integer() }),
  ),
  recentOrders: t.Array(recentOrderSchema),
  topProducts: t.Array(
    t.Object({
      detailProductId: t.String(),
      sku: t.String(),
      productName: t.String(),
      colorName: t.Nullable(t.String()),
      quantitySold: t.Integer(),
      revenue: t.Integer(),
      imageUrl: t.Nullable(t.String()),
    }),
  ),
  pendingTasks: t.Object({
    orderAwaitingFulfillment: t.Integer(),
    outOfStockProducts: t.Integer(),
    lowStockProducts: t.Integer(),
    unreadMessages: t.Integer(),
    draftProducts: t.Integer(),
  }),
});

const bucket = <T extends ReturnType<typeof t.Object>>(item: T) =>
  t.Object({ total: t.Integer(), items: t.Array(item) });

const pendingSchema = t.Object({
  orderAwaitingAction: bucket(pendingOrderSchema),
  outOfStockProducts: bucket(stockItemSchema),
  lowStockProducts: bucket(stockItemSchema),
  unreadMessages: bucket(
    t.Object({
      id: t.String(),
      name: t.String(),
      email: t.String(),
      subject: t.String(),
      createdAt: t.String(),
    }),
  ),
  draftProducts: bucket(
    t.Object({
      id: t.String(),
      name: t.String(),
      baseSku: t.String(),
      updatedAt: t.String(),
    }),
  ),
});

export const adminDashboardController = (c: Container) =>
  new Elysia({ name: "admin-dashboard-controller", prefix: "/admin/dashboard" })
    .use(adminSessionPlugin(c))
    // Statis (`/pending`) didaftarkan sebelum rute lain agar tidak tertangkap parameter.
    .get(
      "/pending",
      async ({ query, request }) => ({
        data: await runAction(
          c.logger,
          c.useCases.dashboard.getPending,
          { limit: query.limit },
          contextOf(request),
        ),
      }),
      {
        requirePermission: "dashboard.read",
        query: pendingQuery,
        response: { 200: dataEnvelope(pendingSchema), ...errorResponses },
      },
    )
    .get(
      "/",
      async ({ query, request }) => ({
        data: await runAction(
          c.logger,
          c.useCases.dashboard.getDashboard,
          { startDate: query.start_date, endDate: query.end_date, groupBy: query.group_by },
          contextOf(request),
        ),
      }),
      {
        requirePermission: "dashboard.read",
        query: dashboardQuery,
        response: { 200: dataEnvelope(dashboardSchema), ...errorResponses },
      },
    );

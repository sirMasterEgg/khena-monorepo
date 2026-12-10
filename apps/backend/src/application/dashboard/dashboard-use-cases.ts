import type { DashboardDto, DashboardPendingDto, DashboardStockItemDto } from "@khena/shared";
import { buildBucketPeriods, type PeriodInput, resolvePeriod } from "../../domain/dashboard/period";
import type { OrderRepository } from "../../domain/order/order.repository";
import { addDays, daysBetween, jakartaDay, jakartaStartOfDay } from "../../domain/shared/calendar";
import { ACTIVE_DELIVERY_STATUSES } from "../order/delivery-use-cases";
import type { Clock } from "../ports/clock.port";
import type { DashboardQuery, InstantRange } from "../ports/dashboard.query";
import type { FileStorage } from "../ports/file-storage.port";
import type { StockQuery, StockReorderRow } from "../ports/stock.query";
import type { UseCase } from "../shared/use-case";

const RECENT_ORDERS_LIMIT = 5;
const TOP_PRODUCTS_LIMIT = 5;
const LOW_STOCK_LIMIT = 5;
export const PENDING_DEFAULT_LIMIT = 5;

interface Deps {
  dashboard: DashboardQuery;
  stock: StockQuery;
  orders: OrderRepository;
  storage: FileStorage;
  clock: Clock;
}

const imageUrl = (storage: FileStorage, key: string | null) =>
  key ? storage.publicUrl(key) : null;

function toStockItem(row: StockReorderRow, storage: FileStorage): DashboardStockItemDto {
  return {
    variantId: row.variantId,
    sku: row.sku,
    productName: row.productName,
    quantity: row.stock,
    minStockAlert: row.minAlert,
    imageUrl: imageUrl(storage, row.imageKey),
  };
}

/** Order yang pengirimannya terlambat (jadwal kirim sebelum hari ini dan belum selesai/batal). */
async function overdueDeliveries(orders: OrderRepository, today: string) {
  return orders.listDeliveries({ statuses: ACTIVE_DELIVERY_STATUSES, beforeDay: today });
}

export class GetDashboardUseCase implements UseCase<PeriodInput, DashboardDto> {
  readonly name = "dashboard.summary.get";
  constructor(private readonly deps: Deps) {}

  async execute(input: PeriodInput): Promise<DashboardDto> {
    const { dashboard, stock, orders, storage, clock } = this.deps;
    const today = jakartaDay(clock.now());
    const period = resolvePeriod(input, today);
    // Tanggal kalender Jakarta menjadi rentang instan [awal hari mulai, awal hari setelah akhir).
    const range: InstantRange = {
      from: jakartaStartOfDay(period.startDate),
      to: jakartaStartOfDay(addDays(period.endDate, 1)),
    };

    const [
      summary,
      totalNewCustomers,
      totalContactMessages,
      salesRows,
      recent,
      top,
      lowStock,
      stockStats,
      awaiting,
      unread,
      drafts,
      overdue,
    ] = await Promise.all([
      dashboard.summary(range),
      dashboard.newCustomers(range),
      dashboard.contactMessages(range),
      dashboard.salesOverview(range, period.groupBy),
      dashboard.recentOrders(range, RECENT_ORDERS_LIMIT),
      dashboard.topProducts(range, TOP_PRODUCTS_LIMIT),
      stock.listReorder({ page: 1, limit: LOW_STOCK_LIMIT }),
      stock.stats(),
      dashboard.ordersAwaitingAction(1),
      dashboard.unreadMessages(1),
      dashboard.draftProducts(1),
      overdueDeliveries(orders, today),
    ]);

    // Bucket kosong diisi 0 di sini (bukan di SQL) supaya grafik tidak bolong.
    const byPeriod = new Map(salesRows.map((row) => [row.period, row]));
    const salesOverview = buildBucketPeriods(period, period.groupBy).map((bucket) => ({
      period: bucket,
      revenue: byPeriod.get(bucket)?.revenue ?? 0,
      orders: byPeriod.get(bucket)?.orders ?? 0,
    }));

    return {
      period,
      totalRevenue: summary.totalRevenue,
      totalOrders: summary.totalOrders,
      totalNewCustomers,
      totalContactMessages,
      salesOverview,
      recentOrders: recent.map((row) => ({
        id: row.id,
        invoiceNumber: row.invoiceNumber,
        orderDate: row.orderDate.toISOString(),
        customerName: row.buyerName,
        total: row.total,
        status: row.status,
        channel: row.channel,
      })),
      topProducts: top.map((row) => ({
        variantId: row.variantId,
        sku: row.sku,
        productName: row.productName,
        colorName: row.colorName,
        quantitySold: row.quantitySold,
        revenue: row.revenue,
        imageUrl: imageUrl(storage, row.imageKey),
      })),
      lowStock: lowStock.items.map((row) => toStockItem(row, storage)),
      pendingTasks: {
        ordersAwaitingAction: awaiting.total,
        overdueDeliveries: overdue.length,
        outOfStockProducts: stockStats.totalOutOfStock,
        lowStockProducts: stockStats.totalRunningLow,
        unreadMessages: unread.total,
        draftProducts: drafts.total,
      },
    };
  }
}

/** Daftar tugas tertunda (kondisi terkini, tidak mengikuti filter tanggal). */
export class GetPendingTasksUseCase implements UseCase<{ limit?: number }, DashboardPendingDto> {
  readonly name = "dashboard.pending.get";
  constructor(private readonly deps: Deps) {}

  async execute(input: { limit?: number }): Promise<DashboardPendingDto> {
    const { dashboard, stock, orders, storage, clock } = this.deps;
    const limit = input.limit ?? PENDING_DEFAULT_LIMIT;
    const today = jakartaDay(clock.now());

    const [awaiting, overdue, outOfStock, runningLow, unread, drafts] = await Promise.all([
      dashboard.ordersAwaitingAction(limit),
      overdueDeliveries(orders, today),
      stock.listReorder({ page: 1, limit, status: "OUT_OF_STOCK" }),
      stock.listReorder({ page: 1, limit, status: "RUNNING_LOW" }),
      dashboard.unreadMessages(limit),
      dashboard.draftProducts(limit),
    ]);

    return {
      orderAwaitingAction: {
        total: awaiting.total,
        items: awaiting.rows.map((row) => ({
          id: row.id,
          invoiceNumber: row.invoiceNumber,
          orderDate: row.orderDate.toISOString(),
          customerName: row.buyerName,
          total: row.total,
          status: row.status,
          channel: row.channel,
        })),
      },
      overdueDeliveries: {
        total: overdue.length,
        items: overdue.slice(0, limit).map((order) => {
          const deliveryDate = order.deliveryDate ?? today;
          return {
            id: order.id,
            invoiceNumber: order.invoiceNumber,
            customerName: order.buyerName,
            deliveryDate,
            daysOverdue: daysBetween(deliveryDate, today),
            status: order.status,
          };
        }),
      },
      outOfStockProducts: {
        total: outOfStock.total,
        items: outOfStock.items.map((row) => toStockItem(row, storage)),
      },
      lowStockProducts: {
        total: runningLow.total,
        items: runningLow.items.map((row) => toStockItem(row, storage)),
      },
      unreadMessages: {
        total: unread.total,
        items: unread.rows.map((row) => ({
          id: row.id,
          name: row.name,
          email: row.email,
          subject: row.subject,
          createdAt: row.createdAt.toISOString(),
        })),
      },
      draftProducts: {
        total: drafts.total,
        items: drafts.rows.map((row) => ({
          id: row.id,
          name: row.name,
          baseSku: row.baseSku,
          updatedAt: row.updatedAt.toISOString(),
        })),
      },
    };
  }
}

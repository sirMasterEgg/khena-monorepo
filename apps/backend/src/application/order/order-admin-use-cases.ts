import type {
  AdminOrderDetailDto,
  AdminOrderStatsDto,
  CreateManualOrderRequest,
  MarkOrderPackedRequest,
  OrderInvoiceDto,
  OrderShippingLabelDto,
  UpdateOrderDetailsRequest,
  VariantSearchItemDto,
} from "@khena/shared";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import {
  assertCanEditDetails,
  assertCanPackItem,
  assertCheckoutItems,
  assertOfflineItems,
  normalizePostalCode,
  type OrderWithItems,
} from "../../domain/order/order";
import type { OrderRepository } from "../../domain/order/order.repository";
import { assertValidDate } from "../../domain/purchasing/purchase-order";
import { jakartaNoon } from "../../domain/shared/calendar";
import { BusinessRuleError, NotFoundError } from "../../domain/shared/errors";
import type { Clock } from "../ports/clock.port";
import type { CsvCodec } from "../ports/csv-codec.port";
import type { FileStorage } from "../ports/file-storage.port";
import type { IdGenerator } from "../ports/id-generator.port";
import type { OrderCatalogQuery } from "../ports/order-catalog.query";
import type { ShippingRateProvider } from "../ports/shipping-rate-provider.port";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { type AdminOrderDetailDeps, buildAdminOrderDetail } from "./admin-order-detail";
import { COMPANY_INFO } from "./company-info";
import { createOfflineOrder } from "./create-offline-order";
import { loadPurchasableLines } from "./load-purchasable-lines";

export const MAX_BULK_ORDER_IDS = 50;

/** Memuat order untuk ekspor/cetak: urutan sama dengan `ids`, 404 kalau ada yang tidak ditemukan. */
async function loadOrdersByIds(
  orders: OrderRepository,
  ids: readonly string[],
): Promise<OrderWithItems[]> {
  if (ids.length === 0) throw new BusinessRuleError("ids must not be empty");
  if (ids.length > MAX_BULK_ORDER_IDS) throw new BusinessRuleError("maximum 50 ids per request");
  const unique = [...new Set(ids)];
  const found = await orders.findByIds(unique);
  const byId = new Map(found.map((order) => [order.id, order]));
  return unique.map((id) => {
    const order = byId.get(id);
    if (!order) throw new NotFoundError("order not found");
    return order;
  });
}

function itemName(item: { productName: string; colorName: string | null }): string {
  return item.colorName ? `${item.productName} - ${item.colorName}` : item.productName;
}

export class OrderStatsUseCase implements UseCase<undefined, AdminOrderStatsDto> {
  readonly name = "order.order.stats";
  constructor(private readonly deps: { orders: OrderRepository }) {}

  async execute(): Promise<AdminOrderStatsDto> {
    const stats = await this.deps.orders.stats();
    const c = stats.countsByStatus;
    const awaitingFulfillment = c.pending + c.processing;
    return {
      totalRevenue: stats.totalRevenue,
      totalOrders: stats.totalOrders,
      averageOrderValue:
        stats.totalOrders > 0 ? Math.round(stats.totalRevenue / stats.totalOrders) : 0,
      awaitingFulfillment,
      total: {
        allOrders: stats.totalOrders,
        awaitingFulfillment,
        pending: c.pending,
        processing: c.processing,
        shipped: c.shipped,
        completed: c.completed,
        cancelled: c.cancelled,
      },
    };
  }
}

export class CreateManualOrderUseCase
  implements UseCase<CreateManualOrderRequest, AdminOrderDetailDto>
{
  readonly name = "order.order.create_manual";

  constructor(
    private readonly deps: {
      variants: VariantRepository;
      shipping: ShippingRateProvider;
      clock: Clock;
      ids: IdGenerator;
      uow: UnitOfWork;
    } & AdminOrderDetailDeps,
  ) {}

  async execute(input: CreateManualOrderRequest, ctx: ActionContext): Promise<AdminOrderDetailDto> {
    assertOfflineItems(input.items);
    assertCheckoutItems(input.items);
    assertValidDate(input.orderDate);
    if (input.deliveryDate !== undefined) {
      assertValidDate(input.deliveryDate);
      if (input.deliveryDate < input.orderDate) {
        throw new BusinessRuleError("delivery date must not be before order date");
      }
    }
    const shipping = input.shipping
      ? {
          address: input.shipping.address.trim(),
          city: input.shipping.city.trim(),
          province: input.shipping.province.trim(),
          postalCode: normalizePostalCode(input.shipping.postalCode),
        }
      : null;
    const lines = await loadPurchasableLines(this.deps.variants, input.items);

    // Ongkir: manual kalau diisi, kalau tidak dihitung dari penyedia (HTTP di luar transaksi).
    const shippingAmount =
      input.shippingAmount ??
      (shipping
        ? (
            await this.deps.shipping.cheapestRate({
              destinationPostalCode: shipping.postalCode,
              items: lines.map((l) => ({
                sku: l.sku,
                unitPrice: l.unitPrice,
                weightGrams: l.weightGrams,
                quantity: l.quantity,
              })),
            })
          ).price
        : 0);

    const now = this.deps.clock.now();
    const order = await this.deps.uow.run((repos) =>
      createOfflineOrder(
        repos,
        this.deps.ids,
        {
          channel: "order_sales",
          prefix: "SO",
          reason: "order_sales",
          status: "pending",
          isPacked: false,
          lines,
          customerId: input.customerId,
          orderDate: jakartaNoon(input.orderDate),
          now,
          paymentMethod: input.paymentMethod,
          cashierName: null,
          note: input.note?.trim() || null,
          promoCode: input.promoCode?.trim() || null,
          shippingAmount,
          shipping,
          deliveryDate: input.deliveryDate ?? null,
          deliveryTimeSlot: input.deliveryTimeSlot ?? null,
          deliveryNotes: input.deliveryNotes?.trim() || null,
        },
        ctx.actor,
      ),
    );
    return buildAdminOrderDetail(this.deps, order);
  }
}

export interface UpdateOrderDetailsInput extends UpdateOrderDetailsRequest {
  id: string;
}

export class UpdateOrderDetailsUseCase
  implements UseCase<UpdateOrderDetailsInput, AdminOrderDetailDto>
{
  readonly name = "order.order.update_details";

  constructor(private readonly deps: { uow: UnitOfWork } & AdminOrderDetailDeps) {}

  async execute(input: UpdateOrderDetailsInput, ctx: ActionContext): Promise<AdminOrderDetailDto> {
    if (input.deliveryDate) assertValidDate(input.deliveryDate);
    const updated = await this.deps.uow.run(async (repos) => {
      const order = await repos.orders.findByIdForUpdate(input.id);
      if (!order) throw new NotFoundError("order not found");
      assertCanEditDetails(order);
      const clean = (value: string | null | undefined) =>
        value === undefined ? undefined : value?.trim() || null;
      const patch = {
        deliveryDate: input.deliveryDate,
        deliveryTimeSlot: input.deliveryTimeSlot,
        deliveryNotes: clean(input.deliveryNotes),
        note: clean(input.note),
        adminNote: clean(input.adminNote),
      };
      // Hanya field yang dikirim yang diubah.
      const defined = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
      if (Object.keys(defined).length > 0) await repos.orders.update(order.id, defined, ctx.actor);
      return repos.orders.findById(order.id);
    });
    if (!updated) throw new NotFoundError("order not found");
    return buildAdminOrderDetail(this.deps, updated);
  }
}

export interface MarkOrderPackedInput extends MarkOrderPackedRequest {
  id: string;
}

export class MarkOrderPackedUseCase implements UseCase<MarkOrderPackedInput, AdminOrderDetailDto> {
  readonly name = "order.order.mark_packed";

  constructor(private readonly deps: { uow: UnitOfWork } & AdminOrderDetailDeps) {}

  async execute(input: MarkOrderPackedInput, ctx: ActionContext): Promise<AdminOrderDetailDto> {
    const updated = await this.deps.uow.run(async (repos) => {
      const order = await repos.orders.findByIdForUpdate(input.id);
      if (!order) throw new NotFoundError("order not found");
      assertCanPackItem(order);
      if (!order.items.some((item) => item.id === input.itemId)) {
        throw new NotFoundError("order item not found");
      }
      await repos.orders.updateItem(input.itemId, { isPacked: input.isPacked }, ctx.actor);
      return repos.orders.findById(order.id);
    });
    if (!updated) throw new NotFoundError("order not found");
    return buildAdminOrderDetail(this.deps, updated);
  }
}

export const ORDER_CSV_COLUMNS = [
  "invoice_number",
  "order_date",
  "customer_name",
  "customer_email",
  "customer_phone",
  "status",
  "total_items",
  "total_quantity",
  "subtotal",
  "shipping_cost",
  "discount",
  "total",
  "shipping_address",
  "shipping_city",
  "shipping_province",
  "shipping_zip_code",
  "tracking_number",
  "delivery_date",
  "delivery_time_slot",
  "delivery_notes",
] as const;

export class ExportOrdersCsvUseCase implements UseCase<{ ids: string[] }, string> {
  readonly name = "order.order.export_csv";
  constructor(private readonly deps: { orders: OrderRepository; csv: CsvCodec }) {}

  async execute(input: { ids: string[] }): Promise<string> {
    const orders = await loadOrdersByIds(this.deps.orders, input.ids);
    return this.deps.csv.stringify(
      orders.map((o) => ({
        invoice_number: o.invoiceNumber,
        order_date: o.orderDate.toISOString(),
        customer_name: o.buyerName,
        customer_email: o.buyerEmail ?? "",
        customer_phone: o.buyerPhone ?? "",
        status: o.status,
        total_items: o.items.length,
        total_quantity: o.items.reduce((sum, i) => sum + i.quantity, 0),
        subtotal: o.subtotal,
        shipping_cost: o.shippingAmount,
        discount: o.discountAmount,
        total: o.total,
        shipping_address: o.shippingAddress ?? "",
        shipping_city: o.shippingCity ?? "",
        shipping_province: o.shippingProvince ?? "",
        shipping_zip_code: o.shippingPostalCode ?? "",
        tracking_number: o.trackingNumber ?? "",
        delivery_date: o.deliveryDate ?? "",
        delivery_time_slot: o.deliveryTimeSlot ?? "",
        delivery_notes: o.deliveryNotes ?? "",
      })),
      ORDER_CSV_COLUMNS,
    );
  }
}

export class OrderInvoicesUseCase implements UseCase<{ ids: string[] }, OrderInvoiceDto[]> {
  readonly name = "order.order.invoices";
  constructor(private readonly deps: { orders: OrderRepository }) {}

  async execute(input: { ids: string[] }): Promise<OrderInvoiceDto[]> {
    const orders = await loadOrdersByIds(this.deps.orders, input.ids);
    return orders.map((o) => ({
      invoiceNumber: o.invoiceNumber,
      orderDate: o.orderDate.toISOString(),
      status: o.status,
      paymentStatus: o.paymentStatus,
      paymentMethod: o.paymentMethod,
      company: COMPANY_INFO,
      customer: { name: o.buyerName, email: o.buyerEmail, phone: o.buyerPhone },
      shipping:
        o.shippingAddress && o.shippingCity && o.shippingProvince && o.shippingPostalCode
          ? {
              address: o.shippingAddress,
              city: o.shippingCity,
              province: o.shippingProvince,
              postalCode: o.shippingPostalCode,
            }
          : null,
      items: o.items.map((i) => ({
        sku: i.sku,
        name: itemName(i),
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        lineTotal: i.lineTotal,
      })),
      subtotal: o.subtotal,
      shippingAmount: o.shippingAmount,
      discountCode: o.discountCode,
      discountAmount: o.discountAmount,
      total: o.total,
      deliveryNotes: o.deliveryNotes,
    }));
  }
}

export class OrderShippingLabelsUseCase
  implements UseCase<{ ids: string[] }, OrderShippingLabelDto[]>
{
  readonly name = "order.order.shipping_labels";
  constructor(private readonly deps: { orders: OrderRepository; catalog: OrderCatalogQuery }) {}

  async execute(input: { ids: string[] }): Promise<OrderShippingLabelDto[]> {
    const orders = await loadOrdersByIds(this.deps.orders, input.ids);
    const weights = await this.deps.catalog.weights([
      ...new Set(orders.flatMap((o) => o.items.map((i) => i.variantId))),
    ]);
    return orders.map((o) => ({
      invoiceNumber: o.invoiceNumber,
      orderDate: o.orderDate.toISOString(),
      sender: COMPANY_INFO,
      recipient: {
        name: o.buyerName,
        phone: o.buyerPhone,
        address: o.shippingAddress,
        city: o.shippingCity,
        province: o.shippingProvince,
        postalCode: o.shippingPostalCode,
      },
      courierCode: o.courierCode,
      courierService: o.courierService,
      trackingNumber: o.trackingNumber,
      deliveryNotes: o.deliveryNotes,
      items: o.items.map((i) => ({ sku: i.sku, name: itemName(i), quantity: i.quantity })),
      totalItems: o.items.reduce((sum, i) => sum + i.quantity, 0),
      totalWeightGram: o.items.reduce(
        (sum, i) => sum + (weights.get(i.variantId) ?? 0) * i.quantity,
        0,
      ),
    }));
  }
}

export const MAX_VARIANT_SEARCH_RESULTS = 20;

export class SearchOrderVariantsUseCase
  implements UseCase<{ search?: string }, VariantSearchItemDto[]>
{
  readonly name = "order.order.search_variants";
  constructor(private readonly deps: { catalog: OrderCatalogQuery; storage: FileStorage }) {}

  async execute(input: { search?: string }): Promise<VariantSearchItemDto[]> {
    const rows = await this.deps.catalog.searchVariants(input.search, MAX_VARIANT_SEARCH_RESULTS);
    return rows.map((row) => ({
      variantId: row.variantId,
      sku: row.sku,
      name: itemName(row),
      price: row.price,
      stock: row.stock,
      imageUrl: row.imageKey ? this.deps.storage.publicUrl(row.imageKey) : null,
    }));
  }
}

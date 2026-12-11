import type {
  LogMarketplaceOrderRequest,
  MarketplaceImportResultDto,
  MarketplaceImportRowResultDto,
  MarketplaceOrderDto,
  MarketplaceStatsDto,
} from "@khena/shared";
import {
  marketplaceUnitPrice,
  normalizeMarketplaceName,
  normalizeMarketplaceOrderId,
} from "../../domain/order/marketplace";
import type { OrderWithItems } from "../../domain/order/order";
import { assertOfflineItems } from "../../domain/order/order";
import type { OrderRepository } from "../../domain/order/order.repository";
import { assertValidDate } from "../../domain/purchasing/purchase-order";
import type { Actor } from "../../domain/shared/actor";
import { jakartaNoon } from "../../domain/shared/calendar";
import {
  BusinessRuleError,
  ConflictError,
  DomainError,
  NotFoundError,
} from "../../domain/shared/errors";
import type { PageQuery, Paginated } from "../../domain/shared/pagination";
import { appendStockMovements } from "../catalog/stock-movements";
import type { Clock } from "../ports/clock.port";
import type { CsvCodec } from "../ports/csv-codec.port";
import type { IdGenerator } from "../ports/id-generator.port";
import type { Repositories, UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { assertEnoughStock } from "./create-offline-order";

export const MARKETPLACE_CSV_COLUMNS = [
  "marketplace",
  "date",
  "order_id",
  "buyer_name",
  "variant_sku",
  "quantity",
  "revenue",
] as const;

export const MAX_IMPORT_ROWS = 1000;

function toMarketplaceOrderDto(order: OrderWithItems): MarketplaceOrderDto {
  return {
    id: order.id,
    marketplace: order.marketplaceName ?? "",
    orderId: order.invoiceNumber,
    buyerName: order.buyerName,
    orderDate: order.orderDate.toISOString(),
    total: order.total,
    items: order.items.map((item) => ({
      sku: item.sku,
      name: item.colorName ? `${item.productName} - ${item.colorName}` : item.productName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      revenue: item.lineTotal,
    })),
  };
}

/**
 * Mencatat satu order marketplace di dalam `uow.run`: cek duplikat → kunci varian → cek stok →
 * order `completed`/`paid` + item → ledger `marketplace`. Nomor invoice = nomor pesanan marketplace.
 */
async function recordMarketplaceOrder(
  repos: Repositories,
  ids: IdGenerator,
  input: LogMarketplaceOrderRequest,
  now: Date,
  actor: Actor,
): Promise<OrderWithItems> {
  const marketplace = normalizeMarketplaceName(input.marketplace);
  const orderId = normalizeMarketplaceOrderId(input.orderId);
  const buyerName = input.buyerName.trim();
  if (!buyerName) throw new BusinessRuleError("buyer name is required");
  assertValidDate(input.date);
  const items = input.items.map((item) => ({
    ...item,
    sku: item.variantSku.trim().toUpperCase(),
  }));
  assertOfflineItems(items);

  if (await repos.orders.findMarketplaceOrder(marketplace, orderId)) {
    throw new ConflictError("marketplace order already recorded");
  }
  // Nomor invoice unik lintas kanal: nomor yang sama dari marketplace lain / kanal lain ditolak.
  if (await repos.orders.findByInvoice(orderId)) {
    throw new ConflictError("order id already in use");
  }
  const found = new Map(
    (await repos.variants.findSellableBySkus(items.map((i) => i.sku))).map((v) => [v.sku, v]),
  );
  const missing = items.filter((i) => !found.has(i.sku)).map((i) => i.sku);
  if (missing.length > 0) throw new NotFoundError(`sku not found: ${missing.join(", ")}`);

  const lines = items.map((item) => {
    const variant = found.get(item.sku);
    if (!variant) throw new NotFoundError(`sku not found: ${item.sku}`);
    return {
      ...variant,
      quantity: item.quantity,
      unitPrice: marketplaceUnitPrice(item.sku, item.quantity, item.revenue),
      revenue: item.revenue,
    };
  });

  await repos.variants.lockForUpdate(lines.map((l) => l.variantId));
  assertEnoughStock(lines, await repos.stock.balances(lines.map((l) => l.variantId)));

  const total = lines.reduce((sum, l) => sum + l.revenue, 0);
  const id = ids.next();
  const created = await repos.orders.create(
    {
      id,
      invoiceNumber: orderId,
      channel: "marketplace",
      orderDate: jakartaNoon(input.date),
      status: "completed",
      paymentStatus: "paid",
      userId: null,
      customerId: null,
      buyerName,
      buyerEmail: null,
      buyerPhone: null,
      shippingAddress: null,
      shippingCity: null,
      shippingProvince: null,
      shippingPostalCode: null,
      deliveryNotes: null,
      courierCode: null,
      courierService: null,
      trackingNumber: null,
      subtotal: total,
      shippingAmount: 0,
      discountId: null,
      discountCode: null,
      discountAmount: 0,
      total,
      paymentProvider: null,
      paymentToken: null,
      paymentUrl: null,
      paymentType: null,
      paymentExpiresAt: null,
      paidAt: now,
      cancelledAt: null,
      cancelReason: null,
      adminNote: null,
      trackingTokenHash: null,
      paymentMethod: null,
      cashierName: null,
      note: null,
      marketplaceName: marketplace,
      deliveryDate: null,
      deliveryTimeSlot: null,
    },
    lines.map((line) => ({
      id: ids.next(),
      orderId: id,
      variantId: line.variantId,
      sku: line.sku,
      productName: line.productName,
      colorName: line.colorName,
      unitPrice: line.unitPrice,
      quantity: line.quantity,
      lineTotal: line.revenue,
      isPacked: null,
      unitCost: line.capitalPrice,
    })),
    actor,
  );
  await appendStockMovements(
    repos,
    lines.map((line) => ({
      id: ids.next(),
      variantId: line.variantId,
      quantity: -line.quantity,
      reason: "marketplace" as const,
      referenceId: id,
      note: null,
    })),
    { actor },
    ids,
  );
  return created;
}

export class MarketplaceTemplateUseCase implements UseCase<undefined, string> {
  readonly name = "marketplace.order.template";
  constructor(private readonly deps: { csv: CsvCodec }) {}

  async execute(): Promise<string> {
    return this.deps.csv.stringify(
      [
        {
          marketplace: "shopee",
          date: "2026-01-15",
          order_id: "SHP-2026-0001",
          buyer_name: "Contoh Pembeli",
          variant_sku: "CHR-001-BLK",
          quantity: 2,
          revenue: 500_000,
        },
        {
          marketplace: "tokopedia",
          date: "2026-01-16",
          order_id: "TKP-2026-0044",
          buyer_name: "Contoh Pembeli Dua",
          variant_sku: "TBL-009-OAK",
          quantity: 1,
          revenue: 900_000,
        },
      ],
      MARKETPLACE_CSV_COLUMNS,
    );
  }
}

export class MarketplaceStatsUseCase implements UseCase<undefined, MarketplaceStatsDto> {
  readonly name = "marketplace.order.stats";
  constructor(private readonly deps: { orders: OrderRepository }) {}

  async execute(): Promise<MarketplaceStatsDto> {
    return this.deps.orders.marketplaceStats();
  }
}

export class ListMarketplaceOrdersUseCase
  implements UseCase<PageQuery & { marketplace?: string }, Paginated<MarketplaceOrderDto>>
{
  readonly name = "marketplace.order.list";
  constructor(private readonly deps: { orders: OrderRepository }) {}

  async execute(
    input: PageQuery & { marketplace?: string },
  ): Promise<Paginated<MarketplaceOrderDto>> {
    const page = await this.deps.orders.listForAdmin({
      page: input.page,
      limit: input.limit,
      channel: "marketplace",
      marketplaceName: input.marketplace ? normalizeMarketplaceName(input.marketplace) : undefined,
    });
    const full = await this.deps.orders.findByIds(page.items.map((row) => row.order.id));
    return { ...page, items: full.map(toMarketplaceOrderDto) };
  }
}

export class LogMarketplaceOrderUseCase
  implements UseCase<LogMarketplaceOrderRequest, MarketplaceOrderDto>
{
  readonly name = "marketplace.order.log";
  constructor(private readonly deps: { clock: Clock; ids: IdGenerator; uow: UnitOfWork }) {}

  async execute(
    input: LogMarketplaceOrderRequest,
    ctx: ActionContext,
  ): Promise<MarketplaceOrderDto> {
    const now = this.deps.clock.now();
    const order = await this.deps.uow.run((repos) =>
      recordMarketplaceOrder(repos, this.deps.ids, input, now, ctx.actor),
    );
    return toMarketplaceOrderDto(order);
  }
}

export class DeleteMarketplaceOrderUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "marketplace.order.delete";
  constructor(private readonly deps: { ids: IdGenerator; uow: UnitOfWork }) {}

  async execute(input: { id: string }, ctx: ActionContext): Promise<{ id: string }> {
    await this.deps.uow.run(async (repos) => {
      const order = await repos.orders.findByIdForUpdate(input.id);
      if (!order || order.channel !== "marketplace") {
        throw new NotFoundError("marketplace order not found");
      }
      // Ledger append-only: stok dikembalikan dengan baris pasangan, bukan menghapus baris lama.
      await repos.variants.lockForUpdate(order.items.map((item) => item.variantId));
      await appendStockMovements(
        repos,
        order.items.map((item) => ({
          id: this.deps.ids.next(),
          variantId: item.variantId,
          quantity: item.quantity,
          reason: "marketplace_cancel" as const,
          referenceId: order.id,
          note: null,
        })),
        ctx,
        this.deps.ids,
      );
      await repos.orders.softDelete(order.id, ctx.actor);
    });
    return { id: input.id };
  }
}

interface ParsedRow {
  row: number;
  marketplace: string;
  date: string;
  orderId: string;
  buyerName: string;
  variantSku: string;
  quantity: number;
  revenue: number;
}

function parseRow(raw: Record<string, string>, row: number): ParsedRow {
  const field = (key: (typeof MARKETPLACE_CSV_COLUMNS)[number]) => (raw[key] ?? "").trim();
  const quantity = Number(field("quantity"));
  const revenue = Number(field("revenue"));
  const parsed = {
    row,
    marketplace: field("marketplace"),
    date: field("date"),
    orderId: field("order_id"),
    buyerName: field("buyer_name"),
    variantSku: field("variant_sku").toUpperCase(),
    quantity,
    revenue,
  };
  for (const [key, value] of [
    ["marketplace", parsed.marketplace],
    ["date", parsed.date],
    ["order_id", parsed.orderId],
    ["buyer_name", parsed.buyerName],
    ["variant_sku", parsed.variantSku],
  ] as const) {
    if (!value) throw new BusinessRuleError(`${key} is required`);
  }
  normalizeMarketplaceName(parsed.marketplace);
  assertValidDate(parsed.date);
  if (!Number.isInteger(quantity) || quantity < 1) throw new BusinessRuleError("invalid quantity");
  if (!Number.isInteger(revenue) || revenue < 0) throw new BusinessRuleError("invalid revenue");
  return parsed;
}

export class ImportMarketplaceCsvUseCase
  implements UseCase<{ text: string }, MarketplaceImportResultDto>
{
  readonly name = "marketplace.order.import";
  constructor(
    private readonly deps: { clock: Clock; ids: IdGenerator; uow: UnitOfWork; csv: CsvCodec },
  ) {}

  async execute(input: { text: string }, ctx: ActionContext): Promise<MarketplaceImportResultDto> {
    let raws: Record<string, string>[];
    try {
      raws = this.deps.csv.parse(input.text);
    } catch {
      throw new BusinessRuleError("invalid csv file");
    }
    if (raws.length === 0) throw new BusinessRuleError("csv file has no rows");
    if (raws.length > MAX_IMPORT_ROWS) throw new BusinessRuleError("too many rows");
    const missingColumns = MARKETPLACE_CSV_COLUMNS.filter((c) => !(c in (raws[0] ?? {})));
    if (missingColumns.length > 0) {
      throw new BusinessRuleError(`missing csv columns: ${missingColumns.join(", ")}`);
    }

    const results = new Map<number, MarketplaceImportRowResultDto>();
    const groups = new Map<string, ParsedRow[]>();
    raws.forEach((raw, index) => {
      const row = index + 1;
      try {
        const parsed = parseRow(raw, row);
        const key = `${parsed.marketplace.toLowerCase()}\u0000${parsed.orderId}`;
        groups.set(key, [...(groups.get(key) ?? []), parsed]);
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        results.set(row, {
          row,
          orderId: (raw.order_id ?? "").trim(),
          variantSku: (raw.variant_sku ?? "").trim(),
          status: "failed",
          error: error.message,
        });
      }
    });

    const now = this.deps.clock.now();
    for (const rows of groups.values()) {
      const first = rows[0];
      if (!first) continue;
      try {
        // Satu order = satu transaksi: kegagalan satu order tidak membatalkan order lain.
        await this.deps.uow.run((repos) =>
          recordMarketplaceOrder(
            repos,
            this.deps.ids,
            {
              marketplace: first.marketplace,
              date: first.date,
              orderId: first.orderId,
              buyerName: first.buyerName,
              items: rows.map((r) => ({
                variantSku: r.variantSku,
                quantity: r.quantity,
                revenue: r.revenue,
              })),
            },
            now,
            ctx.actor,
          ),
        );
        for (const r of rows) {
          results.set(r.row, {
            row: r.row,
            orderId: r.orderId,
            variantSku: r.variantSku,
            status: "success",
          });
        }
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        for (const r of rows) {
          results.set(r.row, {
            row: r.row,
            orderId: r.orderId,
            variantSku: r.variantSku,
            status: "failed",
            error: error.message,
          });
        }
      }
    }

    const ordered = [...results.values()].sort((a, b) => a.row - b.row);
    const successCount = ordered.filter((r) => r.status === "success").length;
    return {
      total: ordered.length,
      successCount,
      failedCount: ordered.length - successCount,
      results: ordered,
    };
  }
}

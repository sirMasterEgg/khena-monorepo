import type {
  CreatePurchaseOrderDraftRequest,
  CreatePurchaseOrderRequest,
  PurchaseOrderStatsDto,
  PurchaseOrderStatus,
  UpdatePurchaseOrderRequest,
} from "@khena/shared";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import {
  assertCanDelete,
  assertCanTransition,
  assertDeliveryDate,
  assertEditable,
  assertValidLines,
  buildPoInvoiceNumber,
  calculateTotalAmount,
  PO_INVOICE_PREFIX,
  type PurchaseOrderLineInput,
  type PurchaseOrderWithItems,
  poInvoicePeriod,
} from "../../domain/purchasing/purchase-order";
import type {
  PurchaseOrderListQuery,
  PurchaseOrderListRow,
  PurchaseOrderPatch,
  PurchaseOrderRepository,
} from "../../domain/purchasing/purchase-order.repository";
import type { SupplierRepository } from "../../domain/purchasing/supplier.repository";
import { BusinessRuleError, NotFoundError } from "../../domain/shared/errors";
import type { Paginated } from "../../domain/shared/pagination";
import { appendStockMovements } from "../catalog/stock-movements";
import type { Clock } from "../ports/clock.port";
import type { IdGenerator } from "../ports/id-generator.port";
import type { Repositories, UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

interface CreateDeps {
  ids: IdGenerator;
  uow: UnitOfWork;
}

function withIds(ids: IdGenerator, lines: readonly PurchaseOrderLineInput[]) {
  return lines.map((line) => ({ ...line, id: ids.next() }));
}

/** Semua varian harus masih aktif; error `product not found` seperti service lama. */
async function assertVariantsExist(variants: VariantRepository, lines: PurchaseOrderLineInput[]) {
  if (lines.length === 0) return;
  const found = await variants.findActiveByIds(lines.map((line) => line.variantId));
  if (found.length !== lines.length) throw new NotFoundError("product not found");
}

async function createPurchaseOrder(
  deps: CreateDeps,
  input: CreatePurchaseOrderDraftRequest,
  status: PurchaseOrderStatus,
  ctx: ActionContext,
): Promise<PurchaseOrderWithItems> {
  const lines = input.products ?? [];
  assertValidLines(lines, { allowEmpty: status === "draft" });
  assertDeliveryDate(input.orderDate, input.expectedDeliveryDate ?? null);

  return deps.uow.run(async (repos) => {
    if (!(await repos.suppliers.findById(input.supplierId))) {
      throw new NotFoundError("supplier not found");
    }
    await assertVariantsExist(repos.variants, lines);
    // Nomor berurutan per bulan dari tanggal pesan (bukan max() seperti project lama).
    const sequence = await repos.invoiceSequences.next(
      PO_INVOICE_PREFIX,
      poInvoicePeriod(input.orderDate),
      ctx.actor,
    );
    return repos.purchaseOrders.create(
      {
        id: deps.ids.next(),
        supplierId: input.supplierId,
        invoiceNumber: buildPoInvoiceNumber(input.orderDate, sequence),
        orderDate: input.orderDate,
        expectedDeliveryDate: input.expectedDeliveryDate ?? null,
        totalAmount: calculateTotalAmount(lines),
        note: input.note?.trim() || null,
        status,
      },
      withIds(deps.ids, lines),
      ctx.actor,
    );
  });
}

export class CreatePurchaseOrderUseCase
  implements UseCase<CreatePurchaseOrderRequest, PurchaseOrderWithItems>
{
  readonly name = "purchasing.purchase_order.create";
  constructor(private readonly deps: CreateDeps) {}
  execute(input: CreatePurchaseOrderRequest, ctx: ActionContext) {
    return createPurchaseOrder(this.deps, input, "ordered", ctx);
  }
}

export class CreatePurchaseOrderDraftUseCase
  implements UseCase<CreatePurchaseOrderDraftRequest, PurchaseOrderWithItems>
{
  readonly name = "purchasing.purchase_order.create_draft";
  constructor(private readonly deps: CreateDeps) {}
  execute(input: CreatePurchaseOrderDraftRequest, ctx: ActionContext) {
    return createPurchaseOrder(this.deps, input, "draft", ctx);
  }
}

export class ListPurchaseOrdersUseCase
  implements UseCase<PurchaseOrderListQuery, Paginated<PurchaseOrderListRow>>
{
  readonly name = "purchasing.purchase_order.list";
  constructor(private readonly deps: { purchaseOrders: PurchaseOrderRepository }) {}
  execute(input: PurchaseOrderListQuery) {
    return this.deps.purchaseOrders.list(input);
  }
}

export class PurchaseOrderStatsUseCase implements UseCase<undefined, PurchaseOrderStatsDto> {
  readonly name = "purchasing.purchase_order.stats";
  constructor(
    private readonly deps: {
      purchaseOrders: PurchaseOrderRepository;
      suppliers: SupplierRepository;
    },
  ) {}

  async execute(): Promise<PurchaseOrderStatsDto> {
    const [stats, totalSuppliers] = await Promise.all([
      this.deps.purchaseOrders.stats(),
      this.deps.suppliers.countActive(),
    ]);
    return { ...stats, totalSuppliers };
  }
}

export class GetPurchaseOrderUseCase implements UseCase<{ id: string }, PurchaseOrderWithItems> {
  readonly name = "purchasing.purchase_order.get";
  constructor(private readonly deps: { purchaseOrders: PurchaseOrderRepository }) {}

  async execute(input: { id: string }) {
    const order = await this.deps.purchaseOrders.findById(input.id);
    if (!order) throw new NotFoundError("purchase order not found");
    return order;
  }
}

export class UpdatePurchaseOrderUseCase
  implements UseCase<UpdatePurchaseOrderRequest & { id: string }, PurchaseOrderWithItems>
{
  readonly name = "purchasing.purchase_order.update";
  constructor(private readonly deps: { ids: IdGenerator; uow: UnitOfWork; clock: Clock }) {}

  async execute(input: UpdatePurchaseOrderRequest & { id: string }, ctx: ActionContext) {
    return this.deps.uow.run(async (repos) => {
      // Kunci baris PO dulu: PATCH bersamaan untuk PO yang sama berjalan berurutan.
      const existing = await repos.purchaseOrders.lockById(input.id);
      if (!existing) throw new NotFoundError("purchase order not found");

      const nextStatus = this.resolveNextStatus(existing.status, input.status);
      const changesContent =
        input.supplierId !== undefined ||
        input.orderDate !== undefined ||
        input.expectedDeliveryDate !== undefined ||
        input.note !== undefined ||
        input.products !== undefined;
      if (changesContent) assertEditable(existing.status);

      if (input.supplierId !== undefined && !(await repos.suppliers.findById(input.supplierId))) {
        throw new NotFoundError("supplier not found");
      }
      const orderDate = input.orderDate ?? existing.orderDate;
      const expected =
        input.expectedDeliveryDate !== undefined
          ? input.expectedDeliveryDate
          : existing.expectedDeliveryDate;
      if (input.orderDate !== undefined || input.expectedDeliveryDate !== undefined) {
        assertDeliveryDate(orderDate, expected);
      }

      const lines: PurchaseOrderLineInput[] =
        input.products ??
        existing.items.map((item) => ({
          variantId: item.variantId,
          quantity: item.quantity,
          unitCost: item.unitCost,
        }));
      if (input.products !== undefined) {
        assertValidLines(input.products);
        await assertVariantsExist(repos.variants, input.products);
      }
      // Draft boleh kosong, tetapi PO yang benar-benar dipesan tidak boleh nihil item.
      if (nextStatus === "ordered" && lines.length === 0) {
        throw new BusinessRuleError("draft must have at least one product before ordering");
      }

      const patch: PurchaseOrderPatch = {};
      if (input.supplierId !== undefined) patch.supplierId = input.supplierId;
      if (input.orderDate !== undefined) patch.orderDate = input.orderDate;
      if (input.expectedDeliveryDate !== undefined) {
        patch.expectedDeliveryDate = input.expectedDeliveryDate;
      }
      if (input.note !== undefined) patch.note = input.note?.trim() || null;
      if (nextStatus !== undefined) patch.status = nextStatus;
      if (input.products !== undefined) {
        patch.totalAmount = calculateTotalAmount(input.products);
        await repos.purchaseOrders.replaceItems(
          existing.id,
          withIds(this.deps.ids, input.products),
          ctx.actor,
        );
      }
      if (nextStatus === "received") {
        patch.receivedAt = this.deps.clock.now();
        await this.recordReceivedStock(repos, existing, lines, ctx);
      }
      if (Object.keys(patch).length > 0) {
        await repos.purchaseOrders.update(existing.id, patch, ctx.actor);
      }
      const updated = await repos.purchaseOrders.findById(existing.id);
      if (!updated) throw new NotFoundError("purchase order not found");
      return updated;
    });
  }

  /**
   * Status yang dikirim sama dengan sekarang dianggap "tidak berubah" hanya untuk draft/ordered
   * (formulir edit mengirim status apa adanya). Untuk received/cancelled (terminal) tetap ditolak,
   * sehingga PATCH `received` kedua tidak pernah menambah stok lagi.
   */
  private resolveNextStatus(current: PurchaseOrderStatus, requested?: PurchaseOrderStatus) {
    if (requested === undefined) return undefined;
    if (requested === current && (current === "draft" || current === "ordered")) return undefined;
    assertCanTransition(current, requested);
    return requested;
  }

  /** Satu baris ledger per item, harga modal = unit_cost item PO. Dalam transaksi yang sama. */
  private async recordReceivedStock(
    repos: Repositories,
    order: PurchaseOrderWithItems,
    lines: PurchaseOrderLineInput[],
    ctx: ActionContext,
  ) {
    // Urutan kunci terurut di repository (anti-deadlock dengan checkout).
    await repos.variants.lockForUpdate(lines.map((line) => line.variantId));
    await appendStockMovements(
      repos,
      lines.map((line) => ({
        id: this.deps.ids.next(),
        variantId: line.variantId,
        quantity: line.quantity,
        reason: "purchase_order" as const,
        referenceId: order.id,
        note: `purchase order ${order.invoiceNumber}`,
        unitCost: line.unitCost,
      })),
      ctx,
      this.deps.ids,
    );
  }
}

export class DeletePurchaseOrderUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "purchasing.purchase_order.delete";
  constructor(private readonly deps: { uow: UnitOfWork }) {}

  async execute(input: { id: string }, ctx: ActionContext) {
    return this.deps.uow.run(async (repos) => {
      const existing = await repos.purchaseOrders.lockById(input.id);
      if (!existing) throw new NotFoundError("purchase order not found");
      assertCanDelete(existing.status);
      await repos.purchaseOrders.softDelete(existing.id, ctx.actor);
      return { id: existing.id };
    });
  }
}

import type { CreatePosOrderRequest, PosOrderDto } from "@khena/shared";
import type { AdministratorRepository } from "../../domain/access/administrator.repository";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import { assertCheckoutItems, assertOfflineItems } from "../../domain/order/order";
import type { Actor } from "../../domain/shared/actor";
import type { Clock } from "../ports/clock.port";
import type { IdGenerator } from "../ports/id-generator.port";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { createOfflineOrder } from "./create-offline-order";
import { loadPurchasableLines } from "./load-purchasable-lines";

/**
 * Transaksi kasir (POS): order langsung `completed` dan `paid`, nomor `POS-`, stok dipotong dengan
 * alasan `pos`. Kalau ada customer, statistiknya langsung diperbarui di transaksi yang sama.
 */
export class CreatePosOrderUseCase implements UseCase<CreatePosOrderRequest, PosOrderDto> {
  readonly name = "pos.order.create";

  constructor(
    private readonly deps: {
      variants: VariantRepository;
      administrators: AdministratorRepository;
      clock: Clock;
      ids: IdGenerator;
      uow: UnitOfWork;
    },
  ) {}

  async execute(input: CreatePosOrderRequest, ctx: ActionContext): Promise<PosOrderDto> {
    assertOfflineItems(input.items);
    assertCheckoutItems(input.items);
    const lines = await loadPurchasableLines(this.deps.variants, input.items);
    const now = this.deps.clock.now();
    const cashierName = input.cashierName?.trim() || (await this.cashierNameOf(ctx.actor));

    const order = await this.deps.uow.run((repos) =>
      createOfflineOrder(
        repos,
        this.deps.ids,
        {
          channel: "pos",
          prefix: "POS",
          reason: "pos",
          status: "completed",
          isPacked: null,
          lines,
          customerId: input.customerId ?? null,
          // Transaksi POS terjadi sekarang; tanggal bisnis mengikuti Asia/Jakarta (kalender di domain).
          orderDate: now,
          now,
          paymentMethod: input.paymentMethod,
          cashierName,
          note: input.note?.trim() || null,
          promoCode: input.promoCode?.trim() || null,
          shippingAmount: 0,
          shipping: null,
          deliveryDate: null,
          deliveryTimeSlot: null,
          deliveryNotes: null,
        },
        ctx.actor,
      ),
    );
    return {
      id: order.id,
      invoiceNumber: order.invoiceNumber,
      orderDate: order.orderDate.toISOString(),
      customer: order.customerId ? { id: order.customerId, name: order.buyerName } : null,
      paymentMethod: input.paymentMethod,
      cashierName,
      subtotal: order.subtotal,
      discountCode: order.discountCode,
      discountAmount: order.discountAmount,
      total: order.total,
      items: order.items.map((item) => ({
        sku: item.sku,
        name: item.colorName ? `${item.productName} - ${item.colorName}` : item.productName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        lineTotal: item.lineTotal,
      })),
    };
  }

  /** Nama di struk. String actor (`admin:<id>`) tidak boleh sampai ke pembeli. */
  private async cashierNameOf(actor: Actor): Promise<string> {
    if (actor.kind !== "admin") return "Staff";
    const administrator = await this.deps.administrators.findById(actor.id);
    return administrator?.name ?? "Staff";
  }
}

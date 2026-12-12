import type { CheckoutRequest, CheckoutResultDto } from "@khena/shared";
import type { StockRepository } from "../../domain/catalog/stock.repository";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import type { CustomerRepository } from "../../domain/customer/customer.repository";
import type { DiscountRepository } from "../../domain/discount/discount.repository";
import type { NewsletterRepository } from "../../domain/inquiry/inquiry.repository";
import {
  assertCheckoutItems,
  assertOnlineOrderFields,
  buildInvoiceNumber,
  calculateTotals,
  invoicePeriod,
  normalizePostalCode,
} from "../../domain/order/order";
import { BusinessRuleError, PaymentProviderError } from "../../domain/shared/errors";
import { appendStockMovements } from "../catalog/stock-movements";
import { resolveCustomerForUser } from "../customer/resolve-customer";
import type { Clock } from "../ports/clock.port";
import type { IdGenerator } from "../ports/id-generator.port";
import type { AppLogger } from "../ports/logger.port";
import type { Mailer } from "../ports/mailer.port";
import type { PaymentGateway } from "../ports/payment-gateway.port";
import type { SecureTokens } from "../ports/secure-token.port";
import type { ShippingRateProvider } from "../ports/shipping-rate-provider.port";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import { evaluatePromoForCart } from "../promo/evaluate-promo-for-cart";
import type { ActionContext } from "../shared/action-context";
import { mailFailureFields } from "../shared/mail-failure";
import type { UseCase } from "../shared/use-case";
import { cancelOrderAndRestoreStock } from "./cancel-order";
import { loadPurchasableLines, type PurchasableLine } from "./load-purchasable-lines";
import {
  buildOrderConfirmationEmail,
  type OrderConfirmationEmailInput,
  orderTrackUrl,
} from "./order-confirmation-email";

export const PAYMENT_EXPIRY_HOURS = 24;
const INVOICE_PREFIX = "WEB";

export interface CheckoutInput extends CheckoutRequest {
  userId: string | null;
}

export class CheckoutUseCase implements UseCase<CheckoutInput, CheckoutResultDto> {
  readonly name = "order.checkout.create";

  constructor(
    private readonly deps: {
      variants: VariantRepository;
      stock: StockRepository;
      customers: CustomerRepository;
      discounts: DiscountRepository;
      newsletter: NewsletterRepository;
      shipping: ShippingRateProvider;
      payments: PaymentGateway;
      tokens: SecureTokens;
      clock: Clock;
      ids: IdGenerator;
      uow: UnitOfWork;
      logger: AppLogger;
      paymentProvider: string;
      mailer: Mailer;
      /** Origin webclient tanpa trailing slash, untuk tautan lacak di email konfirmasi. */
      storefrontUrl: string;
    },
  ) {}

  async execute(input: CheckoutInput, ctx: ActionContext): Promise<CheckoutResultDto> {
    // 1–2. Validasi dan baris yang boleh dibeli.
    const postalCode = normalizePostalCode(input.postalCode);
    assertCheckoutItems(input.items);
    const email = input.email.trim().toLowerCase();
    const lines = await loadPurchasableLines(this.deps.variants, input.items);

    // 3. Cek stok tanpa lock supaya gagal cepat (belum menahan koneksi atau memanggil layanan luar).
    await this.assertStock(lines, await this.deps.stock.balances(lines.map((l) => l.variantId)));

    // 3b. Promo: cek awal tanpa kunci supaya kode yang salah gagal sebelum memanggil layanan luar.
    // Evaluasi yang mengikat dilakukan ulang di dalam transaksi (dengan kunci baris diskon).
    const promoCode = input.promoCode?.trim() || null;
    const subtotal = calculateTotals(lines, 0).subtotal;
    if (promoCode) {
      const linkedCustomer = input.userId
        ? await this.deps.customers.findByUserId(input.userId)
        : null;
      await evaluatePromoForCart(this.deps, {
        code: promoCode,
        lines,
        subtotal,
        customerId: linkedCustomer?.id ?? null,
        email,
        now: this.deps.clock.now(),
        lock: false,
      });
    }

    // 4. Ongkir (HTTP ke luar, di luar transaksi).
    const rate = await this.deps.shipping.cheapestRate({
      destinationPostalCode: postalCode,
      items: lines.map((l) => ({
        sku: l.sku,
        unitPrice: l.unitPrice,
        weightGrams: l.weightGrams,
        quantity: l.quantity,
      })),
    });

    // 5. Satu transaksi: kunci varian → cek stok ulang → nomor invoice → order + item → ledger.
    const now = this.deps.clock.now();
    const trackingToken = this.deps.tokens.generate();
    const expiresAt = new Date(now.getTime() + PAYMENT_EXPIRY_HOURS * 60 * 60 * 1000);
    const orderId = this.deps.ids.next();
    const order = await this.deps.uow.run(async (repos) => {
      // Urut id (lockForUpdate) supaya checkout bersamaan tidak saling menunggu dalam urutan berbeda.
      await repos.variants.lockForUpdate(lines.map((l) => l.variantId));
      await this.assertStock(lines, await repos.stock.balances(lines.map((l) => l.variantId)));
      const sequence = await repos.invoiceSequences.next(
        INVOICE_PREFIX,
        invoicePeriod(now),
        ctx.actor,
      );
      // Customer: hanya untuk user login (guest tanpa customer), di dalam transaksi yang sama.
      const customerId = input.userId
        ? await resolveCustomerForUser(
            repos.customers,
            this.deps.ids,
            { id: input.userId, name: input.name, email, phone: input.phone },
            now,
            ctx.actor,
          )
        : null;
      // Promo dievaluasi setelah varian dikunci dan sebelum total dihitung. Baris diskon dikunci
      // (select for update) supaya batas pemakaian tidak terlampaui oleh checkout bersamaan.
      const promo = promoCode
        ? await evaluatePromoForCart(repos, {
            code: promoCode,
            lines,
            subtotal,
            customerId,
            email,
            now,
            lock: true,
          })
        : null;
      const discountAmount = promo ? (promo.freeShipping ? rate.price : promo.discountAmount) : 0;
      const { total } = calculateTotals(lines, rate.price, discountAmount);
      assertOnlineOrderFields({
        channel: "online",
        buyerEmail: email,
        buyerPhone: input.phone.trim(),
        shippingAddress: input.address.trim(),
        shippingCity: input.city.trim(),
        shippingProvince: input.province.trim(),
        shippingPostalCode: postalCode,
        paymentProvider: this.deps.paymentProvider,
        trackingTokenHash: this.deps.tokens.hash(trackingToken),
      });
      const created = await repos.orders.create(
        {
          id: orderId,
          invoiceNumber: buildInvoiceNumber(INVOICE_PREFIX, now, sequence),
          channel: "online",
          orderDate: now,
          status: "pending",
          paymentStatus: "unpaid",
          userId: input.userId,
          customerId,
          buyerName: input.name.trim(),
          buyerEmail: email,
          buyerPhone: input.phone.trim(),
          shippingAddress: input.address.trim(),
          shippingCity: input.city.trim(),
          shippingProvince: input.province.trim(),
          shippingPostalCode: postalCode,
          deliveryNotes: input.deliveryNotes?.trim() || null,
          courierCode: rate.courierCode,
          courierService: rate.courierService,
          trackingNumber: null,
          subtotal,
          shippingAmount: rate.price,
          discountId: promo?.discountId ?? null,
          discountCode: promo?.code ?? null,
          discountAmount,
          total,
          paymentProvider: this.deps.paymentProvider,
          paymentToken: null,
          paymentUrl: null,
          paymentType: null,
          paymentExpiresAt: expiresAt,
          paidAt: null,
          cancelledAt: null,
          cancelReason: null,
          adminNote: null,
          trackingTokenHash: this.deps.tokens.hash(trackingToken),
          paymentMethod: null,
          cashierName: null,
          note: null,
          marketplaceName: null,
          deliveryDate: null,
          deliveryTimeSlot: null,
        },
        lines.map((line) => ({
          id: this.deps.ids.next(),
          orderId,
          variantId: line.variantId,
          sku: line.sku,
          productName: line.productName,
          colorName: line.colorName,
          unitPrice: line.unitPrice,
          quantity: line.quantity,
          lineTotal: line.unitPrice * line.quantity,
          isPacked: null,
          unitCost: null,
        })),
        ctx.actor,
      );
      await appendStockMovements(
        repos,
        lines.map((line) => ({
          id: this.deps.ids.next(),
          variantId: line.variantId,
          quantity: -line.quantity,
          reason: "order" as const,
          referenceId: orderId,
          note: null,
        })),
        ctx,
        this.deps.ids,
      );
      return created;
    });

    // 6. Pembayaran (HTTP ke luar, di luar transaksi). Baris ongkir ikut supaya jumlah item = total.
    try {
      const payment = await this.deps.payments.createPayment({
        invoiceNumber: order.invoiceNumber,
        grossAmount: order.total,
        items: [
          ...lines.map((line) => ({
            id: line.sku,
            name: line.colorName ? `${line.productName} - ${line.colorName}` : line.productName,
            price: line.unitPrice,
            quantity: line.quantity,
          })),
          { id: "SHIPPING", name: "Shipping fee", price: rate.price, quantity: 1 },
          // Potongan promo sebagai baris bernilai negatif supaya jumlah item = gross amount.
          ...(order.discountAmount > 0 && order.discountCode
            ? [
                {
                  id: `PROMO-${order.discountCode}`,
                  name: `Promo ${order.discountCode}`,
                  price: -order.discountAmount,
                  quantity: 1,
                },
              ]
            : []),
        ],
        customer: { name: order.buyerName, email, phone: input.phone.trim() },
        shippingAddress: {
          name: order.buyerName,
          phone: input.phone.trim(),
          address: input.address.trim(),
          city: input.city.trim(),
          postalCode,
        },
        expiryHours: PAYMENT_EXPIRY_HOURS,
      });
      // 7a. Sukses: simpan token dan URL bayar.
      await this.deps.uow.run((repos) =>
        repos.orders.update(
          order.id,
          { paymentToken: payment.token, paymentUrl: payment.redirectUrl },
          ctx.actor,
        ),
      );
      // Sengaja tidak di-await. Berada di dalam `try` aman: method ini tidak pernah melempar, jadi
      // kegagalan email tidak bisa memicu pembatalan order di `catch`.
      void this.sendConfirmationEmail(
        {
          to: email,
          buyerName: order.buyerName,
          invoiceNumber: order.invoiceNumber,
          items: lines.map((l) => ({
            productName: l.productName,
            colorName: l.colorName,
            quantity: l.quantity,
            lineTotal: l.unitPrice * l.quantity,
          })),
          subtotal,
          shippingAmount: rate.price,
          discountAmount: order.discountAmount,
          total: order.total,
          paymentUrl: payment.redirectUrl,
          paymentExpiresAt: expiresAt,
          trackUrl: orderTrackUrl(this.deps.storefrontUrl, order.invoiceNumber, trackingToken),
        },
        { orderId: order.id, requestId: ctx.requestId },
      );
      return {
        orderId: order.id,
        invoiceNumber: order.invoiceNumber,
        subtotal,
        shippingAmount: rate.price,
        discountAmount: order.discountAmount,
        total: order.total,
        paymentStatus: "unpaid",
        redirectUrl: payment.redirectUrl,
        trackingToken,
        paymentExpiresAt: expiresAt.toISOString(),
      };
    } catch (error) {
      // 7b. Gagal: order dibatalkan dan stok dikembalikan, lalu 502.
      await this.deps.uow.run((repos) =>
        cancelOrderAndRestoreStock(repos, this.deps.ids, order, {
          reason: "payment creation failed",
          paymentStatus: "failed",
          now: this.deps.clock.now(),
          actor: ctx.actor,
        }),
      );
      throw error instanceof PaymentProviderError ? error : new PaymentProviderError();
    }
  }

  /**
   * Fire-and-forget (K46): order sudah tersimpan dan pembayaran sudah dibuat, jadi kegagalan email
   * tidak boleh menggagalkan checkout. Badan fungsi async berjalan sinkron sampai `await` pertama,
   * sehingga `mailer.send` sudah dipanggil sebelum `execute` mengembalikan hasil.
   * JANGAN mencatat alamat email, token, atau tautan (00 §7.3).
   */
  private async sendConfirmationEmail(
    input: OrderConfirmationEmailInput,
    meta: { orderId: string; requestId: string },
  ): Promise<void> {
    try {
      await this.deps.mailer.send(buildOrderConfirmationEmail(input));
    } catch (error) {
      this.deps.logger.error(
        {
          type: "system",
          event: "mail.send_failed",
          mail: "order_confirmation",
          entityId: meta.orderId,
          requestId: meta.requestId,
          ...mailFailureFields(error),
        },
        "order confirmation email failed",
      );
    }
  }

  private async assertStock(
    lines: PurchasableLine[],
    balances: Map<string, number>,
  ): Promise<void> {
    for (const line of lines) {
      if ((balances.get(line.variantId) ?? 0) < line.quantity) {
        throw new BusinessRuleError(`insufficient stock for ${line.sku}`);
      }
    }
  }
}

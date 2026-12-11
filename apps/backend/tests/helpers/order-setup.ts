import { CalculateShippingUseCase } from "../../src/application/order/calculate-shipping.use-case";
import { CheckoutUseCase } from "../../src/application/order/checkout.use-case";
import { GetAdminOrderUseCase } from "../../src/application/order/get-admin-order.use-case";
import { GetMyOrderUseCase } from "../../src/application/order/get-my-order.use-case";
import { HandlePaymentNotificationUseCase } from "../../src/application/order/handle-payment-notification.use-case";
import { ListAdminOrdersUseCase } from "../../src/application/order/list-admin-orders.use-case";
import { ListMyOrdersUseCase } from "../../src/application/order/list-my-orders.use-case";
import {
  CreateManualOrderUseCase,
  ExportOrdersCsvUseCase,
  MarkOrderPackedUseCase,
  OrderInvoicesUseCase,
  OrderShippingLabelsUseCase,
  OrderStatsUseCase,
  SearchOrderVariantsUseCase,
  UpdateOrderDetailsUseCase,
} from "../../src/application/order/order-admin-use-cases";
import { TrackOrderUseCase } from "../../src/application/order/track-order.use-case";
import { UpdateOrderStatusUseCase } from "../../src/application/order/update-order-status.use-case";
import type {
  CreatedPayment,
  CreatePaymentRequest,
  PaymentGateway,
  PaymentNotificationSignature,
} from "../../src/application/ports/payment-gateway.port";
import { NodeCsvCodec } from "../../src/infrastructure/csv/csv-codec";
import { FakePaymentGateway } from "../../src/infrastructure/payment/fake-payment-gateway";
import { computeMidtransSignature } from "../../src/infrastructure/payment/midtrans-signature";
import { CryptoSecureTokens } from "../../src/infrastructure/security/crypto-secure-tokens";
import { FakeShippingRateProvider } from "../../src/infrastructure/shipping/fake-shipping-rate-provider";
import { FakeClock } from "../fakes/fake-clock";
import { InMemoryFileStorage } from "../fakes/in-memory-file-storage";
import { InMemoryMailer } from "../fakes/in-memory-mailer";
import { InMemoryOrderCatalogQuery } from "../fakes/in-memory-order-catalog.query";
import { productInput, setupCatalog } from "./catalog-setup";
import { adminCtx } from "./contexts";

export const SERVER_KEY = "test-server-key";

/** Membungkus gateway fake dan mencatat request pembuatan pembayaran. */
class RecordingGateway implements PaymentGateway {
  readonly requests: CreatePaymentRequest[] = [];
  private readonly inner = new FakePaymentGateway({
    serverKey: SERVER_KEY,
    finishRedirectUrl: "http://localhost:3100/checkout/selesai",
  });
  createPayment(request: CreatePaymentRequest): Promise<CreatedPayment> {
    this.requests.push(request);
    return this.inner.createPayment(request);
  }
  verifySignature(input: PaymentNotificationSignature) {
    return this.inner.verifySignature(input);
  }
}

/** Katalog contoh (Kursi stok 20, Sofa WHT stok 0, varian hidden) + semua use case order dengan fake. */
export async function setupOrders() {
  const catalog = setupCatalog();
  const { access } = catalog;
  const clock = new FakeClock(new Date("2026-12-09T10:00:00.000Z"));
  let counter = 0;
  const ids = { next: () => `oid-${++counter}` };
  const gateway = new RecordingGateway();
  const mailer = new InMemoryMailer();
  const tokens = new CryptoSecureTokens();
  const shipping = new FakeShippingRateProvider();
  const storage = new InMemoryFileStorage();
  const orderCatalog = new InMemoryOrderCatalogQuery(access.catalogStore);

  const kursi = await catalog.createProduct.execute(
    productInput(catalog, {
      name: "Kursi Gamma",
      baseSku: "KURSI-001",
      status: "published",
      weightGrams: 6000,
      variants: [
        {
          sku: "KURSI-001-BLK",
          colorId: catalog.black.id,
          price: 750_000,
          visibility: "visible",
          initialStock: 20,
        },
        { sku: "KURSI-001-OAK", price: 750_000, visibility: "hidden", initialStock: 5 },
      ],
    }),
    adminCtx(),
  );
  const sofa = await catalog.createProduct.execute(
    productInput(catalog, { name: "Sofa Alpha", baseSku: "SOFA-001", weightGrams: 40_000 }),
    adminCtx(),
  );
  const kursiBlk = kursi.variants[0];
  if (!kursiBlk) throw new Error("fixture");

  const deps = {
    variants: access.variants,
    stock: access.stock,
    customers: access.customers,
    discounts: access.discounts,
    newsletter: access.newsletter,
    shipping,
    payments: gateway,
    tokens,
    clock,
    ids,
    uow: access.uow,
    logger: catalog.logger,
    paymentProvider: "fake",
    mailer,
    storefrontUrl: "http://localhost:3100",
  };
  const buyer = {
    name: "Budi",
    email: "Budi@Example.com",
    phone: "081234567890",
    address: "Jl. Mawar 1",
    city: "Bandung",
    province: "Jawa Barat",
    postalCode: "40115",
  };

  const notification = (
    invoice: string,
    amount: number,
    status: string,
    extra: Record<string, string> = {},
  ) => {
    const gross = `${amount}.00`;
    return {
      order_id: invoice,
      status_code: "200",
      gross_amount: gross,
      transaction_status: status,
      signature_key: computeMidtransSignature(
        { orderId: invoice, statusCode: "200", grossAmount: gross },
        SERVER_KEY,
      ),
      ...extra,
    };
  };

  return {
    ...catalog,
    clock,
    gateway,
    mailer,
    tokens,
    kursi,
    sofa,
    kursiBlk,
    buyer,
    notification,
    stockOf: async (variantId: string) =>
      (await access.stock.balances([variantId])).get(variantId) ?? 0,
    orders: access.orders,
    quote: new CalculateShippingUseCase({ variants: access.variants, shipping }),
    checkout: new CheckoutUseCase(deps),
    notify: new HandlePaymentNotificationUseCase({
      payments: gateway,
      clock,
      ids,
      uow: access.uow,
      logger: catalog.logger,
    }),
    track: new TrackOrderUseCase({ orders: access.orders, tokens, clock }),
    myList: new ListMyOrdersUseCase({ orders: access.orders }),
    myGet: new GetMyOrderUseCase({ orders: access.orders, clock }),
    adminList: new ListAdminOrdersUseCase({ orders: access.orders }),
    adminGet: new GetAdminOrderUseCase({ orders: access.orders, catalog: orderCatalog, storage }),
    stats: new OrderStatsUseCase({ orders: access.orders }),
    createManual: new CreateManualOrderUseCase({
      variants: access.variants,
      shipping,
      clock,
      ids,
      uow: access.uow,
      catalog: orderCatalog,
      storage,
    }),
    updateDetails: new UpdateOrderDetailsUseCase({
      uow: access.uow,
      catalog: orderCatalog,
      storage,
    }),
    markPacked: new MarkOrderPackedUseCase({ uow: access.uow, catalog: orderCatalog, storage }),
    exportCsv: new ExportOrdersCsvUseCase({ orders: access.orders, csv: new NodeCsvCodec() }),
    invoices: new OrderInvoicesUseCase({ orders: access.orders }),
    shippingLabels: new OrderShippingLabelsUseCase({
      orders: access.orders,
      catalog: orderCatalog,
    }),
    searchVariants: new SearchOrderVariantsUseCase({ catalog: orderCatalog, storage }),
    updateStatus: new UpdateOrderStatusUseCase({
      clock,
      ids,
      uow: access.uow,
      logger: catalog.logger,
      catalog: orderCatalog,
      storage,
    }),
  };
}

export type OrderSetup = Awaited<ReturnType<typeof setupOrders>>;

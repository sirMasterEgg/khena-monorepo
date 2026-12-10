import type {
  CreatePosOrderRequest,
  LogMarketplaceOrderRequest,
  PaymentMethod,
} from "@khena/shared";
import type {
  DeliveryRepository,
  MarketplaceOrderListQuery,
  MarketplaceRepository,
  PosRepository,
} from "../ports/order-channel-repository.port";

// ----- POS -----

/** Metode bayar di UI kasir. "card" tidak ada di API, dipetakan ke debit (keputusan produk lama). */
export type PosUiPaymentMethod = "cash" | "card" | "qris" | "transfer";

export const POS_METHOD_MAP: Record<PosUiPaymentMethod, PaymentMethod> = {
  cash: "cash",
  card: "debit",
  qris: "qris",
  transfer: "transfer",
};

export const searchPosVariants = (repo: PosRepository, search: string) =>
  repo.searchVariants(search.trim());

export interface PosCheckoutInput {
  customerId?: string;
  method: PosUiPaymentMethod;
  items: { sku: string; quantity: number }[];
}

export const createPosOrder = (repo: PosRepository, input: PosCheckoutInput) => {
  const body: CreatePosOrderRequest = {
    // Walk-in: customerId di-OMIT, bukan dikirim null.
    ...(input.customerId ? { customerId: input.customerId } : {}),
    paymentMethod: POS_METHOD_MAP[input.method],
    items: input.items,
  };
  return repo.create(body);
};

export const searchMarketplaceVariants = (repo: MarketplaceRepository, search: string) =>
  repo.searchVariants(search.trim());

// ----- Delivery -----

export const getDeliveryStats = (repo: DeliveryRepository) => repo.stats();
export const getDeliveryWeek = (repo: DeliveryRepository, weekStart: string) =>
  repo.week(weekStart);
export const getOverdueDeliveries = (repo: DeliveryRepository) => repo.overdue();

// ----- Marketplace -----

export const getMarketplaceStats = (repo: MarketplaceRepository) => repo.stats();

export const listMarketplaceOrders = (
  repo: MarketplaceRepository,
  query: MarketplaceOrderListQuery,
) => repo.listOrders(query);

export const logMarketplaceOrder = (
  repo: MarketplaceRepository,
  body: LogMarketplaceOrderRequest,
) =>
  repo.log({
    ...body,
    marketplace: body.marketplace.trim().toLowerCase(),
    orderId: body.orderId.trim(),
    buyerName: body.buyerName.trim(),
  });

export const deleteMarketplaceOrder = (repo: MarketplaceRepository, id: string) => repo.remove(id);

export const importMarketplaceCsv = (repo: MarketplaceRepository, file: File) =>
  repo.importCsv(file);

export const downloadMarketplaceTemplate = (repo: MarketplaceRepository) => repo.downloadTemplate();

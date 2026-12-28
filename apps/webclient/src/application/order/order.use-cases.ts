import type {
  CheckoutRequest,
  CheckoutResultDto,
  MyOrderDetailDto,
  PromoValidationResultDto,
  ShippingQuoteRequest,
  TrackOrderDto,
} from "@khena/shared";
import type { OrderBookmarkStorage } from "../ports/order-bookmark-storage.port";
import type { OrderRepository } from "../ports/order-repository.port";
import { isAppError } from "../shared/app-error";

/**
 * Validasi kode promo untuk isi keranjang; kode dinormalisasi (trim) sebelum dikirim. `email` hanya
 * dikirim kalau terisi: dipakai backend untuk sasaran newsletter subscribers.
 */
export const validatePromo = (
  repo: OrderRepository,
  code: string,
  items: { sku: string; quantity: number }[],
  email?: string,
): Promise<PromoValidationResultDto> =>
  repo.validatePromo({ code: code.trim(), items, email: email || undefined });

export const quoteShipping = (
  repo: OrderRepository,
  input: ShippingQuoteRequest,
  signal?: AbortSignal,
) => repo.quoteShipping(input, signal);

/** Checkout, lalu simpan bookmark pelacakan order (token hanya terlihat sekali di respons ini). */
export async function placeOrder(
  deps: { orders: OrderRepository; bookmarks: OrderBookmarkStorage },
  input: CheckoutRequest,
  now: Date,
  captchaToken: string,
): Promise<CheckoutResultDto> {
  const result = await deps.orders.checkout(
    {
      ...input,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      deliveryNotes: input.deliveryNotes?.trim() || undefined,
    },
    captchaToken,
  );
  deps.bookmarks.add({
    invoiceNumber: result.invoiceNumber,
    trackingToken: result.trackingToken,
    createdAt: now.toISOString(),
  });
  return result;
}

/**
 * Detail order: kalau login dan milik user → endpoint `me`; selain itu token dari tautan (`?token=`)
 * atau bookmark → track. Mengembalikan null kalau semuanya tidak bisa (order tidak ada di perangkat ini).
 */
export async function loadOrder(
  deps: { orders: OrderRepository; bookmarks: OrderBookmarkStorage },
  invoiceNumber: string,
  loggedIn: boolean,
  linkToken?: string,
): Promise<MyOrderDetailDto | TrackOrderDto | null> {
  if (loggedIn) {
    try {
      return await deps.orders.getMine(invoiceNumber);
    } catch (error) {
      if (!isAppError(error) || error.status !== 404) throw error;
    }
  }
  const token = linkToken ?? deps.bookmarks.find(invoiceNumber)?.trackingToken;
  if (!token) return null;
  try {
    return await deps.orders.track(invoiceNumber, token);
  } catch (error) {
    if (isAppError(error) && error.status === 404) return null;
    throw error;
  }
}

export const listMyOrders = (repo: OrderRepository, query: { page: number; limit: number }) =>
  repo.listMine(query);

/** Hanya respons endpoint `me` (login) yang memuat alamat pengiriman. */
export function hasShipping(order: MyOrderDetailDto | TrackOrderDto): order is MyOrderDetailDto {
  return "shipping" in order;
}

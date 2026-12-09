import type {
  OrderBookmark,
  OrderBookmarkStorage,
} from "../../application/ports/order-bookmark-storage.port";

const KEY = "khena.orders.v1";
const MAX = 20;

/** "Pesanan di perangkat ini" untuk pembeli tamu: maksimal 20 terbaru di localStorage. */
export class LocalStorageOrderBookmarks implements OrderBookmarkStorage {
  list(): OrderBookmark[] {
    try {
      const value: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
      return Array.isArray(value) ? (value as OrderBookmark[]) : [];
    } catch {
      return [];
    }
  }

  add(bookmark: OrderBookmark): void {
    const rest = this.list().filter((b) => b.invoiceNumber !== bookmark.invoiceNumber);
    window.localStorage.setItem(KEY, JSON.stringify([bookmark, ...rest].slice(0, MAX)));
  }

  find(invoiceNumber: string): OrderBookmark | null {
    return this.list().find((b) => b.invoiceNumber === invoiceNumber) ?? null;
  }
}

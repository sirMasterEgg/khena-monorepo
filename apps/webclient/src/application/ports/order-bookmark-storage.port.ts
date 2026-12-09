export interface OrderBookmark {
  invoiceNumber: string;
  /** Rahasia pelacakan order guest. JANGAN dikirim ke log. */
  trackingToken: string;
  createdAt: string;
}

export interface OrderBookmarkStorage {
  add(bookmark: OrderBookmark): void;
  list(): OrderBookmark[];
  find(invoiceNumber: string): OrderBookmark | null;
}

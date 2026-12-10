import type {
  BucketRows,
  DashboardQuery,
  DraftProductRow,
  InstantRange,
  PendingOrderRow,
  RecentOrderRow,
  SalesBucketRow,
  TopProductRow,
  UnreadMessageRow,
} from "../../src/application/ports/dashboard.query";

/**
 * Fake read model dashboard: data diisi test, lalu dikembalikan apa adanya. Agregasi SQL yang
 * sebenarnya diuji di integration test Drizzle; di sini yang diuji adalah orkestrasi use case.
 */
export class InMemoryDashboardQuery implements DashboardQuery {
  summaryResult = { totalRevenue: 0, totalOrders: 0 };
  sales: SalesBucketRow[] = [];
  recent: RecentOrderRow[] = [];
  top: TopProductRow[] = [];
  customers = 0;
  messages = 0;
  awaiting: PendingOrderRow[] = [];
  unread: UnreadMessageRow[] = [];
  drafts: DraftProductRow[] = [];

  /** Rentang yang diterima pemanggilan terakhir `summary`, untuk assertion konversi zona waktu. */
  lastRange: InstantRange | null = null;

  async summary(range: InstantRange) {
    this.lastRange = range;
    return this.summaryResult;
  }

  async salesOverview(): Promise<SalesBucketRow[]> {
    return this.sales;
  }

  async recentOrders(_range: InstantRange, limit: number): Promise<RecentOrderRow[]> {
    return this.recent.slice(0, limit);
  }

  async topProducts(_range: InstantRange, limit: number): Promise<TopProductRow[]> {
    return this.top.slice(0, limit);
  }

  async newCustomers(): Promise<number> {
    return this.customers;
  }

  async contactMessages(): Promise<number> {
    return this.messages;
  }

  async ordersAwaitingAction(limit: number): Promise<BucketRows<PendingOrderRow>> {
    return { total: this.awaiting.length, rows: this.awaiting.slice(0, limit) };
  }

  async unreadMessages(limit: number): Promise<BucketRows<UnreadMessageRow>> {
    return { total: this.unread.length, rows: this.unread.slice(0, limit) };
  }

  async draftProducts(limit: number): Promise<BucketRows<DraftProductRow>> {
    return { total: this.drafts.length, rows: this.drafts.slice(0, limit) };
  }
}

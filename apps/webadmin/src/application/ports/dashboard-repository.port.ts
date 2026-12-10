import type { DashboardDto, DashboardGroupBy, DashboardPendingDto } from "@khena/shared";

export interface DashboardQuery {
  /** `YYYY-MM-DD`; kosong = bawaan backend (30 hari terakhir). */
  startDate?: string;
  endDate?: string;
  groupBy?: DashboardGroupBy;
}

export interface DashboardRepository {
  summary(query: DashboardQuery): Promise<DashboardDto>;
  pending(limit: number): Promise<DashboardPendingDto>;
}

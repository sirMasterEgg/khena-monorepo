import type { DashboardQuery, DashboardRepository } from "../ports/dashboard-repository.port";

export const getDashboard = (repo: DashboardRepository, query: DashboardQuery) =>
  repo.summary(query);

export const getDashboardPending = (repo: DashboardRepository, limit: number) =>
  repo.pending(limit);

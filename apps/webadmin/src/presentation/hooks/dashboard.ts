import { useQuery } from "@tanstack/react-query";
import { getDashboard, getDashboardPending } from "../../application/dashboard/dashboard.use-cases";
import type { DashboardQuery } from "../../application/ports/dashboard-repository.port";
import { container } from "../../container";

export function useDashboard(query: DashboardQuery, enabled: boolean) {
  return useQuery({
    queryKey: ["dashboard", "summary", query],
    queryFn: () => getDashboard(container.dashboard, query),
    enabled,
  });
}

export function useDashboardPending(limit: number, enabled = true) {
  return useQuery({
    queryKey: ["dashboard", "pending", { limit }],
    queryFn: () => getDashboardPending(container.dashboard, limit),
    enabled,
  });
}

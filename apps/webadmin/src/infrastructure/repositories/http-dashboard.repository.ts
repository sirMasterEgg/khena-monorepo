import type { DashboardDto, DashboardPendingDto } from "@khena/shared";
import type {
  DashboardQuery,
  DashboardRepository,
} from "../../application/ports/dashboard-repository.port";
import { getData } from "../http/api-client";

export class HttpDashboardRepository implements DashboardRepository {
  summary(query: DashboardQuery) {
    // Kontrak backend mengikuti API lama: query snake_case.
    return getData<DashboardDto>("/admin/dashboard", {
      start_date: query.startDate,
      end_date: query.endDate,
      group_by: query.groupBy,
    });
  }
  pending(limit: number) {
    return getData<DashboardPendingDto>("/admin/dashboard/pending", { limit });
  }
}

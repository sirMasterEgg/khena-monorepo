import type { AdminOrderDetailDto, AdminOrderListItemDto } from "@khena/shared";
import type {
  OrderListQuery,
  OrderRepository,
  UpdateOrderStatusInput,
} from "../../application/ports/order-repository.port";
import { getData, getList, sendData } from "../http/api-client";

export class HttpOrderRepository implements OrderRepository {
  list(query: OrderListQuery) {
    return getList<AdminOrderListItemDto>("/admin/orders", query);
  }
  get(id: string) {
    return getData<AdminOrderDetailDto>(`/admin/orders/${id}`);
  }
  updateStatus(id: string, input: UpdateOrderStatusInput) {
    return sendData<AdminOrderDetailDto>("patch", `/admin/orders/${id}/status`, input);
  }
}

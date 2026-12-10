import type {
  CreateDiscountRequest,
  DiscountDto,
  DiscountListItemDto,
  DiscountStatsDto,
  UpdateDiscountRequest,
} from "@khena/shared";
import type {
  DiscountListQuery,
  DiscountRepository,
} from "../../application/ports/discount-repository.port";
import { getData, getList, sendData } from "../http/api-client";

export class HttpDiscountRepository implements DiscountRepository {
  list(query: DiscountListQuery) {
    return getList<DiscountListItemDto>("/admin/discounts", query);
  }
  stats() {
    return getData<DiscountStatsDto>("/admin/discounts/stats");
  }
  get(id: string) {
    return getData<DiscountDto>(`/admin/discounts/${id}`);
  }
  create(body: CreateDiscountRequest) {
    return sendData<DiscountDto>("post", "/admin/discounts", body);
  }
  update(id: string, body: UpdateDiscountRequest) {
    return sendData<DiscountDto>("patch", `/admin/discounts/${id}`, body);
  }
  async remove(id: string) {
    await sendData<{ id: string }>("delete", `/admin/discounts/${id}`);
  }
}

import type { FinishDto } from "@khena/shared";
import type { FinishRepository } from "../../application/ports/finish-repository.port";
import { getList, sendData } from "../http/api-client";

export class HttpFinishRepository implements FinishRepository {
  list(query: { page: number; limit: number }) {
    return getList<FinishDto>("/admin/finishes", query);
  }
  create(input: { name: string }) {
    return sendData<FinishDto>("post", "/admin/finishes", input);
  }
  async remove(id: string) {
    await sendData<{ id: string }>("delete", `/admin/finishes/${id}`);
  }
}

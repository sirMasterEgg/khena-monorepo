import type { CollectionDetailDto, CollectionDto, CollectionStatsDto } from "@khena/shared";
import type {
  CollectionBody,
  CollectionListQuery,
  CollectionRepository,
} from "../../application/ports/collection-repository.port";
import { getData, getList, sendData } from "../http/api-client";

export class HttpCollectionRepository implements CollectionRepository {
  list(query: CollectionListQuery) {
    return getList<CollectionDto>("/admin/collections", query);
  }
  stats() {
    return getData<CollectionStatsDto>("/admin/collections/stats");
  }
  get(id: string) {
    return getData<CollectionDetailDto>(`/admin/collections/${id}`);
  }
  create(body: CollectionBody) {
    return sendData<CollectionDetailDto>("post", "/admin/collections", body);
  }
  update(id: string, body: Partial<CollectionBody>) {
    return sendData<CollectionDetailDto>("patch", `/admin/collections/${id}`, body);
  }
  async remove(id: string) {
    await sendData<{ id: string }>("delete", `/admin/collections/${id}`);
  }
}

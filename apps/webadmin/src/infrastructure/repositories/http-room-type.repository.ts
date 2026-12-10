import type { RoomTypeDto } from "@khena/shared";
import type { RoomTypeRepository } from "../../application/ports/room-type-repository.port";
import { getList, sendData } from "../http/api-client";

export class HttpRoomTypeRepository implements RoomTypeRepository {
  list(query: { page: number; limit: number; search?: string }) {
    return getList<RoomTypeDto>("/admin/room-types", query);
  }
  create(input: { name: string }) {
    return sendData<RoomTypeDto>("post", "/admin/room-types", input);
  }
  async remove(id: string) {
    await sendData<{ id: string }>("delete", `/admin/room-types/${id}`);
  }
}

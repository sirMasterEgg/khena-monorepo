import type { ListEnvelope, RoomTypeDto } from "@khena/shared";

export interface RoomTypeRepository {
  list(query: { page: number; limit: number; search?: string }): Promise<ListEnvelope<RoomTypeDto>>;
  create(input: { name: string }): Promise<RoomTypeDto>;
  remove(id: string): Promise<void>;
}

import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type { RoomType, RoomTypeWithCount } from "./room-type";

export interface NewRoomType {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
}

/** Semua query baca hanya mengembalikan baris yang belum di-soft delete. */
export interface RoomTypeRepository {
  findById(id: string): Promise<RoomTypeWithCount | null>;
  findBySlug(slug: string): Promise<RoomType | null>;
  list(query: PageQuery & { search?: string }): Promise<Paginated<RoomTypeWithCount>>;
  create(data: NewRoomType, actor: Actor): Promise<RoomType>;
  update(id: string, patch: Partial<Omit<NewRoomType, "id">>, actor: Actor): Promise<RoomType>;
  softDelete(id: string, actor: Actor): Promise<void>;
}

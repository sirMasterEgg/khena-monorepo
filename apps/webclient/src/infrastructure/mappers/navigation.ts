import type { PublicCollectionDto, PublicRoomTypeDto } from "@khena/shared";
import type { NavCollection, NavRoomGroup } from "../../domain/entities/navigation";

/** Room type tanpa kategori published dibuang: kolom kosong di dropdown membingungkan. */
export function toNavRoomGroups(rooms: PublicRoomTypeDto[]): NavRoomGroup[] {
  return rooms
    .map((room) => ({
      id: room.id,
      slug: room.slug,
      name: room.name,
      categories: room.categories.map((c) => ({ id: c.id, slug: c.slug, name: c.name })),
    }))
    .filter((group) => group.categories.length > 0);
}

export function toNavCollections(collections: PublicCollectionDto[]): NavCollection[] {
  return collections.map((c) => ({ id: c.id, slug: c.slug, name: c.name }));
}

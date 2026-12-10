import type { RoomTypeRepository } from "../ports/room-type-repository.port";

// Jumlah room type kecil; 100 = batas maksimum API.
export function listRoomTypes(repo: RoomTypeRepository) {
  return repo.list({ page: 1, limit: 100 });
}

export function createRoomType(repo: RoomTypeRepository, name: string) {
  return repo.create({ name: name.trim() });
}

export function deleteRoomType(repo: RoomTypeRepository, id: string) {
  return repo.remove(id);
}

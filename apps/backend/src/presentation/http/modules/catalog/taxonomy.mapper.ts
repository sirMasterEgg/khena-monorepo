import type { FinishDto, RoomTypeDto } from "@khena/shared";
import type { Finish } from "../../../../domain/catalog/finish";
import type { RoomTypeWithCount } from "../../../../domain/catalog/room-type";

export function toRoomTypeDto(roomType: RoomTypeWithCount): RoomTypeDto {
  return {
    id: roomType.id,
    name: roomType.name,
    slug: roomType.slug,
    sortOrder: roomType.sortOrder,
    categoryCount: roomType.categoryCount,
    createdAt: roomType.createdAt.toISOString(),
    createdBy: roomType.createdBy,
    updatedAt: roomType.updatedAt.toISOString(),
    updatedBy: roomType.updatedBy,
  };
}

export function toFinishDto(finish: Finish): FinishDto {
  return {
    id: finish.id,
    name: finish.name,
    createdAt: finish.createdAt.toISOString(),
    createdBy: finish.createdBy,
    updatedAt: finish.updatedAt.toISOString(),
    updatedBy: finish.updatedBy,
  };
}

import type { AdminCareInstructionDto, FinishDto, RoomTypeDto } from "@khena/shared";
import type { CareInstructionRecord } from "../../../../domain/catalog/care-instruction";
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

export function toAdminCareInstructionDto(care: CareInstructionRecord): AdminCareInstructionDto {
  return {
    id: care.id,
    instruction: care.instruction,
    sortOrder: care.sortOrder,
    createdAt: care.createdAt.toISOString(),
    createdBy: care.createdBy,
    updatedAt: care.updatedAt.toISOString(),
    updatedBy: care.updatedBy,
  };
}

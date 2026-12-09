import type { ColorDto } from "@khena/shared";
import type { Color } from "../../../../domain/catalog/color";

export function toColorDto(color: Color): ColorDto {
  return {
    id: color.id,
    name: color.name,
    hexCode: color.hexCode,
    createdAt: color.createdAt.toISOString(),
    createdBy: color.createdBy,
    updatedAt: color.updatedAt.toISOString(),
    updatedBy: color.updatedBy,
  };
}

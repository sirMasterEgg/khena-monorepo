import type { ColorDto } from "@khena/shared";
import type { ColorView } from "../../../../application/catalog/color-view";
import type { FileStorage } from "../../../../application/ports/file-storage.port";
import { toMediaFileDto } from "../media/media.mapper";

export function toColorDto(color: ColorView, storage: FileStorage): ColorDto {
  return {
    id: color.id,
    name: color.name,
    hexCode: color.hexCode,
    finish: color.finish,
    swatch: color.swatch ? toMediaFileDto(color.swatch, storage) : null,
    notes: color.notes,
    createdAt: color.createdAt.toISOString(),
    createdBy: color.createdBy,
    updatedAt: color.updatedAt.toISOString(),
    updatedBy: color.updatedBy,
  };
}

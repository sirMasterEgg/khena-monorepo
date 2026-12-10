import type { MediaFile } from "../../domain/media/media";
import type { MediaRepository } from "../../domain/media/media.repository";
import { BusinessRuleError } from "../../domain/shared/errors";

/** Media yang dirujuk entitas lain (swatch, dimensi, showcase, gambar varian) harus gambar `ready`. */
export async function assertReadyImage(media: MediaRepository, id: string): Promise<MediaFile> {
  const file = await media.findById(id);
  if (!file || file.status !== "ready" || file.type !== "image") {
    throw new BusinessRuleError("media must be a ready image");
  }
  return file;
}

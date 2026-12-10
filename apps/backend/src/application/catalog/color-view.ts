import type { Color } from "../../domain/catalog/color";
import type { MediaFile } from "../../domain/media/media";
import type { MediaRepository } from "../../domain/media/media.repository";

/** Warna beserta media swatch-nya (diselesaikan di application, bukan di repository warna). */
export type ColorView = Color & { swatch: MediaFile | null };

export async function toColorView(media: MediaRepository, color: Color): Promise<ColorView> {
  const swatch = color.swatchMediaId ? await media.findById(color.swatchMediaId) : null;
  return { ...color, swatch };
}

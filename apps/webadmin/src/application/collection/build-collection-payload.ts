// Fungsi murni: nilai form collection (bentuk backpanel lama) -> body backend.
import type { CollectionStatus } from "@khena/shared";
import type { CollectionBody } from "../ports/collection-repository.port";

export interface CollectionFormValues {
  name: string;
  slug: string;
  status: CollectionStatus;
  /** uuid media cover; kosong = belum dipilih. */
  coverId: string;
  /** uuid media banner (hero). */
  heroId: string;
  /** id varian, berurutan. */
  productIds: string[];
}

export function buildCollectionPayload(values: CollectionFormValues): CollectionBody {
  return {
    name: values.name.trim(),
    slug: values.slug.trim(),
    status: values.status,
    coverMediaId: values.coverId || null,
    bannerMediaId: values.heroId || null,
    variantIds: values.productIds,
  };
}

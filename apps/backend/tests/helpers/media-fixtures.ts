import type { InMemoryMediaStore } from "../fakes/in-memory-media.repository";

/** Menambah baris media langsung ke fake (default: gambar PNG berstatus `ready`). */
export function addMedia(
  store: InMemoryMediaStore,
  id: string,
  patch: Record<string, unknown> = {},
): string {
  const at = new Date("2026-01-01T00:00:00.000Z");
  store.media.push({
    id,
    folderId: null,
    name: `${id}.png`,
    originalName: null,
    type: "image",
    mimeType: "image/png",
    extension: "png",
    sizeBytes: 10,
    objectKey: `media/${id}.png`,
    width: 1,
    height: 1,
    altText: null,
    status: "ready",
    uploadId: null,
    createdAt: at,
    createdBy: "test",
    updatedAt: at,
    updatedBy: "test",
    deletedAt: null,
    deletedBy: null,
    ...patch,
  } as never);
  return id;
}

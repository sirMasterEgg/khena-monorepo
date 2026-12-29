import { FILE_SIGNATURE_BYTES } from "@khena/shared";

/** Byte awal file untuk pemeriksaan magic byte, tanpa membaca seluruh file. */
export async function readFileHead(file: File): Promise<Uint8Array> {
  return new Uint8Array(await file.slice(0, FILE_SIGNATURE_BYTES).arrayBuffer());
}

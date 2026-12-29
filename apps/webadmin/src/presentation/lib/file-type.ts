import { detectFileSignature, FILE_SIGNATURE_BYTES } from "@khena/shared";

/** Memeriksa magic byte file yang dipilih (K73). Backend tetap memeriksa ulang. */
export async function hasFileType(file: File, allowed: readonly string[]): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, FILE_SIGNATURE_BYTES).arrayBuffer());
  const mime = detectFileSignature(head);
  return mime !== null && allowed.includes(mime);
}

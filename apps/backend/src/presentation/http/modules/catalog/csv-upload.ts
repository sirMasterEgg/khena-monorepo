import { PayloadTooLargeError } from "../../../../domain/shared/errors";

/** CSV dibaca utuh di memori dan diproses sekaligus, jadi batasnya jauh di bawah upload lain (K72). */
const MAX_CSV_BYTES = 10 * 1024 * 1024;

export async function readCsvUpload(file: File): Promise<string> {
  if (file.size > MAX_CSV_BYTES) throw new PayloadTooLargeError("file too large");
  return file.text();
}

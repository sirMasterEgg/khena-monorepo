import type { AuditInfo } from "../shared/audit";

/** Penanda di dalam `data` yang dikirim admin: file yang sudah diunggah bertahap, `@upload:<id>`. */
export const UPLOAD_MARKER = "@upload:";

/** File Pages yang diunggah bertahap dan belum dipakai section mana pun (K71). */
export interface PageUploadFile extends AuditInfo {
  id: string;
  objectKey: string;
  uploadId: string;
  mimeType: string;
  sizeBytes: number;
  status: "pending" | "ready";
}

import type { Actor } from "../shared/actor";
import type { PageUploadFile } from "./page-upload";

export type NewPageUpload = Pick<
  PageUploadFile,
  "id" | "objectKey" | "uploadId" | "mimeType" | "sizeBytes"
>;

/** Baris hanya hidup di antara mulai upload dan Save; setelah itu di-soft delete. */
export interface PageUploadRepository {
  findById(id: string): Promise<PageUploadFile | null>;
  /** Status awal selalu `pending`. */
  create(data: NewPageUpload, actor: Actor): Promise<PageUploadFile>;
  markReady(id: string, sizeBytes: number, actor: Actor): Promise<PageUploadFile>;
  softDelete(id: string, actor: Actor): Promise<void>;
}

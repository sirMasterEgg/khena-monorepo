import type { MediaStatus, MediaType } from "@khena/shared";
import type { AuditInfo } from "../shared/audit";
import { BusinessRuleError } from "../shared/errors";

export interface Folder extends AuditInfo {
  id: string;
  name: string;
  parentId: string | null;
  /** Mis. "/products/sofa". */
  path: string;
}

export interface MediaFile extends AuditInfo {
  id: string;
  folderId: string | null;
  /** Path folder pemilik ("/" untuk root). Diisi repository lewat join. */
  folderPath: string;
  name: string;
  originalName: string | null;
  type: MediaType;
  mimeType: string;
  extension: string | null;
  sizeBytes: number;
  objectKey: string;
  width: number | null;
  height: number | null;
  altText: string | null;
  status: MediaStatus;
  uploadId: string | null;
}

/** Tipe file yang boleh masuk media library (sama dengan backend lama). Dicek dari ISI file. */
export const ALLOWED_MEDIA_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "application/pdf",
  "video/mp4",
] as const;

export const MULTIPART_PART_SIZE = 10 * 1024 * 1024;
export const ROOT_PATH = "/";

export function isAllowedMediaMime(mime: string): boolean {
  return (ALLOWED_MEDIA_MIME_TYPES as readonly string[]).includes(mime);
}

/** image/*, video/*, audio/* → kategori itu; selain itu document. */
export function deriveMediaType(mime: string): MediaType {
  const category = mime.split("/")[0];
  if (category === "image" || category === "video" || category === "audio") return category;
  return "document";
}

/** Normalisasi path: "/a//b/" → "/a/b"; kosong → "/". */
export function normalizePath(path: string | undefined | null): string {
  const parts = (path ?? "").split("/").filter((part) => part.trim() !== "");
  return parts.length === 0 ? ROOT_PATH : `/${parts.map((part) => part.trim()).join("/")}`;
}

export function joinPath(parentPath: string, name: string): string {
  return parentPath === ROOT_PATH ? `/${name}` : `${parentPath}/${name}`;
}

export function assertValidFolderName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > 100 || trimmed.includes("/")) {
    throw new BusinessRuleError("invalid folder name");
  }
  return trimmed;
}

/** Nama file aman: tanpa pemisah path, maksimal 255 karakter. */
export function sanitizeFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? "";
  const cleaned = base.trim().slice(0, 255);
  return cleaned === "" ? "file" : cleaned;
}

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "video/mp4": "mp4",
};

/** Ekstensi dari tipe file, BUKAN dari nama kiriman client: "foto.html" tidak boleh menjadi objek .html. */
export function extensionForMime(mime: string): string {
  const extension = EXTENSIONS[mime];
  if (!extension) throw new BusinessRuleError("unsupported file type");
  return extension;
}

/** media/<yyyy>/<mm>/<id>.<ext>: tidak bergantung folder. */
export function buildObjectKey(id: string, extension: string | null, now: Date): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `media/${year}/${month}/${id}${extension ? `.${extension}` : ""}`;
}

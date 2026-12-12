import type { CatalogueFileData } from "@khena/shared";
import { STORAGE_MARKER } from "../../domain/cms/page";
import { BusinessRuleError } from "../../domain/shared/errors";
import type { Clock } from "../ports/clock.port";
import type { PdfInspector } from "../ports/pdf-inspector.port";

/** File yang baru diupload di request ini, dikenali lewat object key-nya. */
export interface UploadedCatalogue {
  key: string;
  bytes: Uint8Array;
  fileName: string;
  mime: string;
}

const MAX_FILE_NAME = 255;

/**
 * Meta katalog (K34) hanya berasal dari server: dihitung dari file yang baru diupload, atau disalin
 * dari baris tersimpan kalau filenya tidak diganti. Nilai kiriman client selalu diabaikan.
 *
 * `data` dan `stored` adalah bentuk tersimpan (`storage:<key>`) yang sudah lolos validasi bentuk.
 */
export async function applyCatalogueFileMeta(
  deps: { pdf: PdfInspector; clock: Clock },
  input: { data: unknown; uploads: UploadedCatalogue[]; stored: unknown },
): Promise<CatalogueFileData> {
  const { edition, fileUrl, thumbnailUrl } = input.data as CatalogueFileData;
  const uploaded = input.uploads.find((file) => fileUrl === `${STORAGE_MARKER}${file.key}`);
  if (uploaded) {
    // Sampul hanya diterima kalau berupa gambar yang diupload bersama PDF ini (K58): nilai lain dari
    // client, termasuk sampul milik PDF lama, dibuang.
    const cover = input.uploads.find(
      (file) => file.mime.startsWith("image/") && thumbnailUrl === `${STORAGE_MARKER}${file.key}`,
    );
    return {
      edition,
      fileUrl,
      fileName: uploaded.fileName.slice(0, MAX_FILE_NAME),
      sizeBytes: uploaded.bytes.byteLength,
      pageCount: await deps.pdf.pageCount(uploaded.bytes),
      updatedAt: deps.clock.now().toISOString(),
      thumbnailUrl: cover ? `${STORAGE_MARKER}${cover.key}` : "",
    };
  }

  const stored = input.stored as CatalogueFileData | null;
  if (input.uploads.length === 0 && stored && stored.fileUrl === fileUrl) {
    const { fileName, sizeBytes, pageCount, updatedAt } = stored;
    const coverUrl = stored.thumbnailUrl ?? "";
    return { edition, fileUrl, fileName, sizeBytes, pageCount, updatedAt, thumbnailUrl: coverUrl };
  }
  throw new BusinessRuleError("catalogue file is required");
}

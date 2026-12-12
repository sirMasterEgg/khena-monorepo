import type { PdfCoverRenderer } from "../ports/pdf-cover-renderer.port";

/**
 * Sampul hanya pelengkap: PDF yang tidak bisa digambar browser (mis. terenkripsi) tetap boleh diupload,
 * dan storefront memakai sampul bawaan. Validitas PDF sendiri diperiksa backend.
 */
export async function renderCatalogueCover(
  renderer: PdfCoverRenderer,
  file: File,
): Promise<File | null> {
  try {
    return await renderer.firstPage(file);
  } catch {
    return null;
  }
}

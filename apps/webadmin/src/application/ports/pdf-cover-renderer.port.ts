export interface PdfCoverRenderer {
  /** Halaman pertama PDF sebagai gambar JPEG. Melempar kalau PDF tidak bisa dibaca. */
  firstPage(file: File): Promise<File>;
}

export interface PdfInspector {
  /** Jumlah halaman. Melempar BusinessRuleError("invalid pdf file") kalau PDF tidak bisa dibaca. */
  pageCount(bytes: Uint8Array): Promise<number>;
}

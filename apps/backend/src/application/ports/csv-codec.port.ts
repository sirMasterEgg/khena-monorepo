/** Baca/tulis CSV. Adapter-nya membungkus paket luar (application tidak boleh mengimpornya). */
export interface CsvCodec {
  /** Baris pertama = header; hasil berupa objek per baris (nilai sudah di-trim, baris kosong dilewati). Melempar error kalau CSV rusak. */
  parse(text: string): Record<string, string>[];
  /** Menulis header + baris dengan urutan kolom `columns`. */
  stringify(rows: Record<string, string | number>[], columns: readonly string[]): string;
}

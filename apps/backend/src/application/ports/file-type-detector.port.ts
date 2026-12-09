/** Tipe file dari ISI (magic bytes), bukan dari nama/klaim client. */
export interface FileTypeDetector {
  detect(bytes: Uint8Array): Promise<{ mime: string; ext: string } | null>;
}

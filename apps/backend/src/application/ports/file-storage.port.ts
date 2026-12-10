export interface StoredObject {
  body: ReadableStream<Uint8Array>;
  contentType: string;
  sizeBytes: number;
}

export interface FileStorage {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  delete(key: string): Promise<void>;
  publicUrl(key: string): string;
  /** Baca objek; error kalau tidak ada. */
  get(key: string): Promise<StoredObject>;
  /** Metadata objek, atau null kalau tidak ada. */
  head(key: string): Promise<{ contentType: string; sizeBytes: number } | null>;
  copy(sourceKey: string, targetKey: string): Promise<void>;
  createMultipart(key: string, contentType: string): Promise<{ uploadId: string }>;
  uploadPart(
    key: string,
    uploadId: string,
    partNumber: number,
    body: Uint8Array,
  ): Promise<{ etag: string }>;
  completeMultipart(
    key: string,
    uploadId: string,
    parts: { partNumber: number; etag: string }[],
  ): Promise<void>;
  abortMultipart(key: string, uploadId: string): Promise<void>;
}

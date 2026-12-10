import type { FileStorage, StoredObject } from "../../src/application/ports/file-storage.port";

export class InMemoryFileStorage implements FileStorage {
  readonly objects = new Map<string, { body: Uint8Array; contentType: string }>();
  readonly deleted: string[] = [];
  /** Kalau diisi, `put` ke-N (mulai 1) melempar error. */
  failOnPut: number | null = null;
  private putCount = 0;
  private readonly multiparts = new Map<
    string,
    { key: string; contentType: string; parts: Map<number, Uint8Array> }
  >();

  async put(key: string, body: Uint8Array, contentType: string) {
    this.putCount += 1;
    if (this.failOnPut === this.putCount) throw new Error("storage unavailable");
    this.objects.set(key, { body, contentType });
  }

  async delete(key: string) {
    this.deleted.push(key);
    this.objects.delete(key);
  }

  publicUrl(key: string) {
    return `http://storage.test/${key}`;
  }

  async get(key: string): Promise<StoredObject> {
    const object = this.objects.get(key);
    if (!object) throw new Error("object not found");
    const body = object.body;
    return {
      body: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(body);
          controller.close();
        },
      }),
      contentType: object.contentType,
      sizeBytes: body.byteLength,
    };
  }

  async head(key: string) {
    const object = this.objects.get(key);
    return object ? { contentType: object.contentType, sizeBytes: object.body.byteLength } : null;
  }

  async copy(sourceKey: string, targetKey: string) {
    const object = this.objects.get(sourceKey);
    if (!object) throw new Error("object not found");
    this.objects.set(targetKey, { ...object });
  }

  async createMultipart(key: string, contentType: string) {
    const uploadId = `upload-${this.multiparts.size + 1}`;
    this.multiparts.set(uploadId, { key, contentType, parts: new Map() });
    return { uploadId };
  }

  async uploadPart(_key: string, uploadId: string, partNumber: number, body: Uint8Array) {
    const upload = this.multiparts.get(uploadId);
    if (!upload) throw new Error("upload not found");
    upload.parts.set(partNumber, body);
    return { etag: `etag-${partNumber}` };
  }

  async completeMultipart(
    key: string,
    uploadId: string,
    parts: { partNumber: number; etag: string }[],
  ) {
    const upload = this.multiparts.get(uploadId);
    if (!upload) throw new Error("upload not found");
    const chunks = [...parts]
      .sort((a, b) => a.partNumber - b.partNumber)
      .map((part) => upload.parts.get(part.partNumber) ?? new Uint8Array());
    const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    this.objects.set(key, { body: merged, contentType: upload.contentType });
    this.multiparts.delete(uploadId);
  }

  async abortMultipart(_key: string, uploadId: string) {
    this.multiparts.delete(uploadId);
  }
}

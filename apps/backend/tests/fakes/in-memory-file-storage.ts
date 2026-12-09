import type { FileStorage } from "../../src/application/ports/file-storage.port";

export class InMemoryFileStorage implements FileStorage {
  readonly objects = new Map<string, { body: Uint8Array; contentType: string }>();
  readonly deleted: string[] = [];
  /** Kalau diisi, `put` ke-N (mulai 1) melempar error. */
  failOnPut: number | null = null;
  private putCount = 0;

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
}

import type { StoredObject } from "../../application/ports/file-storage.port";
import type { PrivateFileStorage } from "../../application/ports/private-file-storage.port";
import type { AppConfig } from "../config/env";

/**
 * Bucket privat (`S3_PRIVATE_BUCKET`) di penyedia yang sama dengan bucket media, memakai kredensial
 * yang sama (K69). Bucket ini tidak boleh punya akses publik, jadi kelas ini tidak membuat URL.
 */
export class BunS3PrivateFileStorage implements PrivateFileStorage {
  readonly visibility = "private";
  private readonly client: Bun.S3Client;

  constructor(config: AppConfig["storage"]) {
    this.client = new Bun.S3Client({
      endpoint: config.endpoint,
      region: config.region,
      bucket: config.privateBucket,
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      virtualHostedStyle: false,
    });
  }

  async put(key: string, body: Uint8Array, contentType: string): Promise<void> {
    await this.client.write(key, body, { type: contentType });
  }

  async delete(key: string): Promise<void> {
    await this.client.delete(key);
  }

  async get(key: string): Promise<StoredObject> {
    const file = this.client.file(key);
    const stat = await file.stat();
    return { body: file.stream(), contentType: stat.type, sizeBytes: stat.size };
  }
}

import type { FileStorage } from "../../application/ports/file-storage.port";
import type { AppConfig } from "../config/env";

/**
 * Object storage via Bun.S3Client (bawaan Bun, tanpa @aws-sdk). Satu kelas untuk S3, R2,
 * dan MinIO. Path-style dipakai karena MinIO lokal tidak mendukung virtual-hosted style
 * tanpa DNS wildcard.
 */
export class BunS3FileStorage implements FileStorage {
  private readonly client: Bun.S3Client;

  constructor(private readonly config: AppConfig["storage"]) {
    this.client = new Bun.S3Client({
      endpoint: config.endpoint,
      region: config.region,
      bucket: config.bucket,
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

  publicUrl(key: string): string {
    return `${this.config.publicBaseUrl}/${key}`;
  }
}

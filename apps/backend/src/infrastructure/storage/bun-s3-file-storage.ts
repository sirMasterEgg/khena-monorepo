import type { FileStorage, StoredObject } from "../../application/ports/file-storage.port";
import type { AppConfig } from "../config/env";
import { S3MultipartClient } from "./s3-multipart-client";

/**
 * Object storage via Bun.S3Client (bawaan Bun, tanpa @aws-sdk). Satu kelas untuk S3, R2,
 * dan MinIO. Path-style dipakai karena MinIO lokal tidak mendukung virtual-hosted style
 * tanpa DNS wildcard.
 * Upload bertahap lewat `S3MultipartClient`.
 */
export class BunS3FileStorage implements FileStorage {
  private readonly client: Bun.S3Client;
  private readonly multipart: S3MultipartClient;

  constructor(private readonly config: AppConfig["storage"]) {
    this.client = new Bun.S3Client({
      endpoint: config.endpoint,
      region: config.region,
      bucket: config.bucket,
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      virtualHostedStyle: false,
    });
    this.multipart = new S3MultipartClient(config);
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

  async get(key: string): Promise<StoredObject> {
    const file = this.client.file(key);
    const stat = await file.stat();
    return { body: file.stream(), contentType: stat.type, sizeBytes: stat.size };
  }

  async head(key: string): Promise<{ contentType: string; sizeBytes: number } | null> {
    const file = this.client.file(key);
    if (!(await file.exists())) return null;
    const stat = await file.stat();
    return { contentType: stat.type, sizeBytes: stat.size };
  }

  async copy(sourceKey: string, targetKey: string): Promise<void> {
    const source = this.client.file(sourceKey);
    await this.client.write(targetKey, source);
  }

  createMultipart(key: string, contentType: string): Promise<{ uploadId: string }> {
    return this.multipart.create(key, contentType);
  }

  uploadPart(
    key: string,
    uploadId: string,
    partNumber: number,
    body: Uint8Array,
  ): Promise<{ etag: string }> {
    return this.multipart.uploadPart(key, uploadId, partNumber, body);
  }

  completeMultipart(
    key: string,
    uploadId: string,
    parts: { partNumber: number; etag: string }[],
  ): Promise<void> {
    return this.multipart.complete(key, uploadId, parts);
  }

  abortMultipart(key: string, uploadId: string): Promise<void> {
    return this.multipart.abort(key, uploadId);
  }
}

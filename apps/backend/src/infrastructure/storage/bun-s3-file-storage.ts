import type { FileStorage, StoredObject } from "../../application/ports/file-storage.port";
import type { AppConfig } from "../config/env";

/**
 * Object storage via Bun.S3Client (bawaan Bun, tanpa @aws-sdk). Satu kelas untuk S3, R2,
 * dan MinIO. Path-style dipakai karena MinIO lokal tidak mendukung virtual-hosted style
 * tanpa DNS wildcard.
 *
 * Multipart: Bun tidak membuka API upload-part manual, jadi tiap part disimpan sebagai objek
 * sementara `<key>.parts/<uploadId>/<nomor>` lalu digabung berurutan lewat writer multipart
 * bawaan Bun saat `completeMultipart`.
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

  async createMultipart(_key: string, _contentType: string): Promise<{ uploadId: string }> {
    return { uploadId: crypto.randomUUID() };
  }

  async uploadPart(
    key: string,
    uploadId: string,
    partNumber: number,
    body: Uint8Array,
  ): Promise<{ etag: string }> {
    await this.client.write(this.partKey(key, uploadId, partNumber), body);
    const digest = new Bun.CryptoHasher("md5").update(body).digest("hex");
    return { etag: digest };
  }

  async completeMultipart(
    key: string,
    uploadId: string,
    parts: { partNumber: number; etag: string }[],
  ): Promise<void> {
    const ordered = [...parts].sort((a, b) => a.partNumber - b.partNumber);
    const writer = this.client.file(key).writer({ partSize: 5 * 1024 * 1024 });
    try {
      for (const part of ordered) {
        const bytes = await this.client.file(this.partKey(key, uploadId, part.partNumber)).bytes();
        writer.write(bytes);
      }
      await writer.end();
    } catch (error) {
      await this.abortMultipart(key, uploadId);
      throw error;
    }
    await this.abortMultipart(key, uploadId); // bersihkan objek part sementara
  }

  async abortMultipart(key: string, uploadId: string): Promise<void> {
    const prefix = `${key}.parts/${uploadId}/`;
    const listed = await this.client.list({ prefix });
    for (const item of listed.contents ?? []) await this.client.delete(item.key);
  }

  private partKey(key: string, uploadId: string, partNumber: number): string {
    return `${key}.parts/${uploadId}/${String(partNumber).padStart(5, "0")}`;
  }
}

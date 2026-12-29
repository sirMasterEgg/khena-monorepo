import { describe, expect, it } from "bun:test";
import { loadConfig } from "../config/env";
import { BunS3FileStorage } from "./bun-s3-file-storage";

const { nodeEnv, storage: config } = loadConfig();
if (nodeEnv !== "test") throw new Error("jalankan lewat bun run test:integration");

const MB = 1024 * 1024;
const storage = new BunS3FileStorage(config);
/** Spasi dan tanda kurung menguji encoding tanda tangan SigV4. */
const newKey = () => `int-test/${crypto.randomUUID()} (1).mp4`;

describe("BunS3FileStorage multipart (MinIO)", () => {
  it("menggabungkan part sesuai nomor dan menyimpan Content-Type dari init", async () => {
    const key = newKey();
    const { uploadId } = await storage.createMultipart(key, "video/mp4");
    const second = await storage.uploadPart(key, uploadId, 2, new Uint8Array([2, 2]));
    const first = await storage.uploadPart(key, uploadId, 1, new Uint8Array(5 * MB).fill(1));
    await storage.completeMultipart(key, uploadId, [
      { partNumber: 2, ...second },
      { partNumber: 1, ...first },
    ]);
    const { body, contentType, sizeBytes } = await storage.get(key);
    const content = await new Response(body).bytes();
    expect({ contentType, sizeBytes }).toEqual({ contentType: "video/mp4", sizeBytes: 5 * MB + 2 });
    expect([content[0], content[5 * MB - 1], content[5 * MB]]).toEqual([1, 1, 2]);
    await storage.delete(key);
  });

  it("abort membuang part; upload yang sudah dibatalkan tidak bisa diteruskan", async () => {
    const key = newKey();
    const { uploadId } = await storage.createMultipart(key, "video/mp4");
    await storage.uploadPart(key, uploadId, 1, new Uint8Array([1]));
    await storage.abortMultipart(key, uploadId);
    const error = await storage
      .uploadPart(key, uploadId, 1, new Uint8Array([1]))
      .catch((e: unknown) => e);
    expect(String(error)).toContain("NoSuchUpload");
  });

  it("etag berisi XML ditolak sebelum masuk XML", async () => {
    const error = await storage
      .completeMultipart("k", "u", [{ partNumber: 1, etag: "</ETag><x>" }])
      .catch((e: unknown) => e);
    expect(String(error)).toContain("invalid multipart etag");
  });
});

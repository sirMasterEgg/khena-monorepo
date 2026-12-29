import { afterAll, describe, expect, it } from "bun:test";
import { loadConfig } from "../config/env";
import { BunS3PrivateFileStorage } from "./bun-s3-private-file-storage";

const { nodeEnv, storage: config } = loadConfig();
if (nodeEnv !== "test") throw new Error("jalankan lewat bun run test:integration");

const PDF = new TextEncoder().encode("%PDF-1.4 rahasia");
const key = `attachments/applicants/${crypto.randomUUID()}.pdf`;
const storage = new BunS3PrivateFileStorage(config);
const anonymous = (bucket: string, path: string) => fetch(`${config.endpoint}/${bucket}${path}`);

describe("BunS3PrivateFileStorage (MinIO)", () => {
  afterAll(() => storage.delete(key));

  it("backend bisa membaca objeknya, orang tanpa kredensial ditolak", async () => {
    await storage.put(key, PDF, "application/pdf");
    const object = await storage.get(key);
    expect(object).toMatchObject({ contentType: "application/pdf", sizeBytes: PDF.byteLength });
    expect(await new Response(object.body).bytes()).toEqual(PDF);

    expect((await anonymous(config.privateBucket, `/${key}`)).status).toBe(403);
    expect((await anonymous(config.privateBucket, "?list-type=2")).status).toBe(403);
    // Tidak tersalin ke bucket media yang publik.
    expect((await anonymous(config.bucket, `/${key}`)).status).toBe(404);
  });

  it("objek yang dihapus tidak bisa dibaca lagi", async () => {
    await storage.put(key, PDF, "application/pdf");
    await storage.delete(key);
    await expect(storage.get(key)).rejects.toThrow();
  });
});

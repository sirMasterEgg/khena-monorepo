# 31 — Upload Admin 500 MB dan Pemeriksaan Magic Byte

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **30**.
- Pola yang dipakai ulang:
  - upload bertahap Media Library (`init` → `part` → `complete` → `abort`): [11](11-backend-katalog-lanjutan-media.md);
  - section CMS, penanda `@file:` dan `storage:`: [16](16-cms-karier-pesan-dashboard.md);
  - katalog PDF maksimal 50 MB dan dihitung halamannya oleh backend (K34): [00 §13](00-aturan-global.md).
- Yang **diganti**: batas gambar Pages 5 MB dari 16, dan cara `BunS3FileStorage` menggabungkan part dari 11.
- Keputusan owner: **K70–K73** ([00 §13.8](00-aturan-global.md#138-keputusan-tambahan-2026-12-29-berlaku-untuk-instruksi-31)).

## 0. Ringkasan

| Upload | Batas sekarang | Batas baru | Cara kirim | Magic byte |
|---|---|---|---|---|
| Media Library (gambar produk, manual PDF, video) | 500 MB | 500 MB | ≤ 10 MB satu request, di atasnya per 10 MB | browser + backend |
| Gambar di Pages (hero, slide, signature) | 5 MB | **500 MB** | ≤ 5 MB ikut request Save, di atasnya per 10 MB | browser + backend |
| Katalog PDF | 50 MB | 50 MB | satu request (tetap) | browser + backend |
| CSV produk, stok, marketplace | 10 MB (browser saja) | 10 MB, **dijaga backend** | satu request (tetap) | tidak diperiksa |
| CV dan lampiran pesan (webclient) | 5 MB | 5 MB | satu request (tetap) | browser + backend |

Alur gambar besar di Pages:

```mermaid
sequenceDiagram
  participant W as Webadmin
  participant B as Backend
  participant S as S3 / MinIO
  W->>W: periksa magic byte
  W->>B: POST /admin/pages/uploads (page, section, tipe, ukuran)
  B->>S: CreateMultipartUpload
  loop per 10 MB
    W->>B: POST /admin/pages/uploads/:id/parts
    Note over B: part 1: magic byte harus sama dengan tipe
    B->>S: UploadPart
  end
  W->>B: POST /admin/pages/uploads/:id/complete
  B->>S: CompleteMultipartUpload, lalu periksa isi dan ukuran
  W->>B: PATCH /admin/pages/:id, data berisi "@upload:<id>"
  Note over B: "@upload:<id>" menjadi "storage:<objectKey>"
```

Tidak ada dependency baru dan tidak ada env baru. Ada **satu migrasi** (tahap 3).

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- **K70:** semua upload admin maksimal 500 MB, kecuali katalog PDF (tetap 50 MB) dan CSV (tetap 10 MB). Batas form publik
  tetap 5 MB.
- **K71:** file besar dikirim per 10 MB. File besar dari Pages memakai tabel dan endpoint khusus dengan permission
  `page.update`, dan **tidak** tampil di Media Library.
- **K72:** batas 10 MB CSV ditegakkan backend. Isi CSV **tidak** diperiksa magic byte-nya.
- **K73:** magic byte diperiksa di browser (webadmin dan webclient) dan di backend. Yang menentukan tetap backend.

### Fakta yang sudah diverifikasi (2026-12-29, jangan diulang)

Seluruh kode di bawah sudah dijalankan di prototipe di atas instruksi 29, per tahap: `bun run verify` (971 test backend),
`test:integration` (107 test), e2e webadmin (`media`, `pages`, `customers`, `marketplaces`, `products`, `stocks`), dan e2e
webclient (`info`).

- **Kenapa tidak satu request:** file 100 MB dalam satu request menaikkan memori backend ke 843 MB. Server Render hanya punya
  512 MB. Bun juga menolak body di atas 128 MB.
- **Kenapa adapter S3 diganti:** cara lama menggabungkan part lewat memori, dan memuncak di 904 MB untuk file 500 MB. Multipart S3
  asli memuncak di 199 MB. `Bun.S3Client` tidak punya API-nya, jadi request ditandatangani sendiri (SigV4).
- **Celah yang ikut tertutup:** ekstensi objek diambil dari nama file kiriman client. File bernama `foto.html` tersimpan sebagai
  `.html` dan disajikan bucket publik sebagai halaman web. Sekarang ekstensi berasal dari tipe file.
- Di `*.int.test.ts`, `await expect(promise).rejects` membuat Bun **menggantung** kalau promise-nya memakai koneksi `pg`. Pakai
  `.catch((e: unknown) => e)` seperti di kode.

### Asumsi (konfirmasi ke owner kalau ragu)

- `POST /api/admin/products/:id/images` tetap 5 MB: webadmin tidak memakainya, gambar produk dipilih dari Media Library.
- Kalau tab ditutup di tengah upload Pages, baris `page_uploads` dan filenya tertinggal. Pembersihan otomatis di luar scope.
- Storefront menampilkan gambar dalam ukuran asli (`images.unoptimized`). Gambar ratusan MB diterima, tetapi pembeli ikut
  mengunduhnya. Owner perlu tahu ini; jangan menambah kompresi sendiri.

### Cara membaca kode di bawah

- "file baru": salin apa adanya.
- Blok `diff`: hapus baris berawalan `-`, tambah baris berawalan `+` (tanpa tandanya). Baris lain hanya penanda tempat. Nomor baris
  bisa bergeser karena instruksi 30; cari berdasarkan **isi**. Kalau baris berawalan `-` tidak ada di file, berhenti dan tanya.
- Path relatif terhadap root repo. Setelah menyalin, jalankan `bun run check` untuk merapikan format.

---

## 1. Tahap 1 — Pengenal magic byte dan multipart S3 asli

Port `FileStorage` tidak berubah, jadi use case yang ada tetap jalan.

1. Pengenal tipe file yang dipakai kedua frontend, dan test yang memastikan hasilnya sama dengan paket `file-type` di backend:

**`apps/backend/src/infrastructure/storage/file-signature.test.ts`** (file baru)

```ts
import { describe, expect, it } from "bun:test";
import { detectFileSignature } from "@khena/shared";
import { MagicBytesFileTypeDetector } from "./file-type-detector";

const bytes = (...parts: (string | number[])[]) => {
  const head = parts.flatMap((part) =>
    typeof part === "string" ? Array.from(part, (char) => char.charCodeAt(0)) : part,
  );
  return new Uint8Array([...head, ...new Array<number>(64).fill(0)]);
};
/** Kotak pertama PNG (IHDR lalu IDAT) supaya tidak dikira APNG. */
const png = bytes(
  [0x89],
  "PNG\r\n",
  [0x1a, 0x0a, 0, 0, 0, 13],
  "IHDR",
  new Array(17).fill(0),
  [0, 0, 0, 0],
  "IDAT",
);
const ftyp = (brand: string) => bytes([0, 0, 0, 24], "ftyp", brand);

/** Pemeriksaan browser (@khena/shared) tidak boleh berbeda dari backend (paket file-type). */
describe("detectFileSignature sejalan dengan file-type", () => {
  const same: [string, Uint8Array][] = [
    ["image/jpeg", bytes([0xff, 0xd8, 0xff, 0xe0])],
    ["image/png", png],
    ["image/gif", bytes("GIF89a")],
    ["image/webp", bytes("RIFF", [1, 0, 0, 0], "WEBPVP8 ")],
    ["application/pdf", bytes("%PDF-1.7\n")],
    ["video/mp4", ftyp("isom")],
    ["video/mp4", ftyp("mp42")],
    ["application/x-cfb", bytes([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])],
  ];
  for (const [mime, file] of same) {
    it(mime, async () => {
      expect(detectFileSignature(file)).toBe(mime);
      expect((await new MagicBytesFileTypeDetector().detect(file))?.mime).toBe(mime);
    });
  }

  it("menolak yang bukan daftar: exe, html, svg, teks, MOV, HEIC, kosong", () => {
    const files = [
      bytes("MZ"),
      bytes("<html>"),
      bytes("<svg"),
      bytes("teks"),
      ftyp("qt  "),
      ftyp("heic"),
    ];
    for (const file of [...files, new Uint8Array()]) expect(detectFileSignature(file)).toBeNull();
  });
});
```

**`packages/shared/src/file-signature.ts`** (file baru)

```ts
/** Byte awal yang cukup untuk mengenali semua tipe di bawah. */
export const FILE_SIGNATURE_BYTES = 16;

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0) =>
  signature.every((byte, index) => bytes[offset + index] === byte);
const ascii = (text: string) => Array.from(text, (char) => char.charCodeAt(0));

const SIGNATURES: readonly { mime: string; matches: (bytes: Uint8Array) => boolean }[] = [
  { mime: "image/jpeg", matches: (b) => startsWith(b, [0xff, 0xd8, 0xff]) },
  {
    mime: "image/png",
    matches: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  { mime: "image/gif", matches: (b) => startsWith(b, ascii("GIF8")) },
  {
    mime: "image/webp",
    matches: (b) => startsWith(b, ascii("RIFF")) && startsWith(b, ascii("WEBP"), 8),
  },
  { mime: "application/pdf", matches: (b) => startsWith(b, ascii("%PDF")) },
  {
    // Kotak `ftyp` juga dipakai MOV, M4V, HEIC, AVIF, dan 3GP: hanya merek MP4 yang diterima.
    mime: "video/mp4",
    matches: (b) =>
      startsWith(b, ascii("ftyp"), 4) &&
      ["isom", "iso2", "iso4", "iso5", "iso6", "mp41", "mp42", "avc1", "dash"].some((brand) =>
        startsWith(b, ascii(brand), 8),
      ),
  },
  // DOC lama (OLE2) dan DOCX (ZIP): wadahnya sama dengan format lain, isi pastinya diperiksa backend.
  {
    mime: "application/x-cfb",
    matches: (b) => startsWith(b, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
  },
  { mime: "application/zip", matches: (b) => startsWith(b, [0x50, 0x4b, 0x03, 0x04]) },
];

/**
 * Tipe file dari magic byte, atau null kalau tidak dikenal. Dipakai browser supaya file palsu
 * ditolak sebelum diunggah (K73). BUKAN batas keamanan: backend selalu memeriksa ulang.
 */
export function detectFileSignature(head: Uint8Array): string | null {
  return SIGNATURES.find((signature) => signature.matches(head))?.mime ?? null;
}
```

**`packages/shared/src/index.ts`**

```diff
@@ -2,6 +2,7 @@ export * from "./captcha";
 export * from "./dto";
 export * from "./enums";
 export * from "./envelope";
+export * from "./file-signature";
 export * from "./logging";
 export * from "./patterns";
 export * from "./permissions";
```

2. Client multipart dan adapter yang memakainya. Setelah diff ini, `bun-s3-file-storage.ts` tidak lagi punya method `partKey` dan
   tidak menyebut `.parts/`:

**`apps/backend/src/infrastructure/storage/bun-s3-file-storage.int.test.ts`** (file baru)

```ts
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
```

**`apps/backend/src/infrastructure/storage/bun-s3-file-storage.ts`**

```diff
@@ -1,17 +1,16 @@
 import type { FileStorage, StoredObject } from "../../application/ports/file-storage.port";
 import type { AppConfig } from "../config/env";
+import { S3MultipartClient } from "./s3-multipart-client";
 
 /**
  * Object storage via Bun.S3Client (bawaan Bun, tanpa @aws-sdk). Satu kelas untuk S3, R2,
  * dan MinIO. Path-style dipakai karena MinIO lokal tidak mendukung virtual-hosted style
  * tanpa DNS wildcard.
- *
- * Multipart: Bun tidak membuka API upload-part manual, jadi tiap part disimpan sebagai objek
- * sementara `<key>.parts/<uploadId>/<nomor>` lalu digabung berurutan lewat writer multipart
- * bawaan Bun saat `completeMultipart`.
+ * Upload bertahap lewat `S3MultipartClient`.
  */
 export class BunS3FileStorage implements FileStorage {
   private readonly client: Bun.S3Client;
+  private readonly multipart: S3MultipartClient;
 
   constructor(private readonly config: AppConfig["storage"]) {
     this.client = new Bun.S3Client({
@@ -22,6 +21,7 @@ export class BunS3FileStorage implements FileStorage {
       secretAccessKey: config.secretAccessKey,
       virtualHostedStyle: false,
     });
+    this.multipart = new S3MultipartClient(config);
   }
 
   async put(key: string, body: Uint8Array, contentType: string): Promise<void> {
@@ -54,48 +54,28 @@ export class BunS3FileStorage implements FileStorage {
     await this.client.write(targetKey, source);
   }
 
-  async createMultipart(_key: string, _contentType: string): Promise<{ uploadId: string }> {
-    return { uploadId: crypto.randomUUID() };
+  createMultipart(key: string, contentType: string): Promise<{ uploadId: string }> {
+    return this.multipart.create(key, contentType);
   }
 
-  async uploadPart(
+  uploadPart(
     key: string,
     uploadId: string,
     partNumber: number,
     body: Uint8Array,
   ): Promise<{ etag: string }> {
-    await this.client.write(this.partKey(key, uploadId, partNumber), body);
-    const digest = new Bun.CryptoHasher("md5").update(body).digest("hex");
-    return { etag: digest };
+    return this.multipart.uploadPart(key, uploadId, partNumber, body);
   }
 
-  async completeMultipart(
+  completeMultipart(
     key: string,
     uploadId: string,
     parts: { partNumber: number; etag: string }[],
   ): Promise<void> {
-    const ordered = [...parts].sort((a, b) => a.partNumber - b.partNumber);
-    const writer = this.client.file(key).writer({ partSize: 5 * 1024 * 1024 });
-    try {
-      for (const part of ordered) {
-        const bytes = await this.client.file(this.partKey(key, uploadId, part.partNumber)).bytes();
-        writer.write(bytes);
-      }
-      await writer.end();
-    } catch (error) {
-      await this.abortMultipart(key, uploadId);
-      throw error;
-    }
-    await this.abortMultipart(key, uploadId); // bersihkan objek part sementara
+    return this.multipart.complete(key, uploadId, parts);
   }
 
-  async abortMultipart(key: string, uploadId: string): Promise<void> {
-    const prefix = `${key}.parts/${uploadId}/`;
-    const listed = await this.client.list({ prefix });
-    for (const item of listed.contents ?? []) await this.client.delete(item.key);
-  }
-
-  private partKey(key: string, uploadId: string, partNumber: number): string {
-    return `${key}.parts/${uploadId}/${String(partNumber).padStart(5, "0")}`;
+  abortMultipart(key: string, uploadId: string): Promise<void> {
+    return this.multipart.abort(key, uploadId);
   }
 }
```

**`apps/backend/src/infrastructure/storage/s3-multipart-client.ts`** (file baru)

```ts
import type { AppConfig } from "../config/env";

type S3Config = Pick<
  AppConfig["storage"],
  "endpoint" | "region" | "bucket" | "accessKeyId" | "secretAccessKey"
>;

const sha256 = (data: string | Uint8Array) =>
  new Bun.CryptoHasher("sha256").update(data).digest("hex");
const hmac = (key: string | Buffer, data: string) =>
  new Bun.CryptoHasher("sha256", key).update(data).digest();
/** Encoding RFC 3986 yang dipakai SigV4 (lebih ketat dari encodeURIComponent). */
const encode = (value: string) =>
  encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );

/** ETag datang kembali dari browser dan disisipkan ke XML: hanya karakter yang aman di XML. */
const ETAG = /^[\w+/=.-]{1,200}$/;

/**
 * Multipart upload S3 asli (Create/UploadPart/Complete/Abort). `Bun.S3Client` tidak membuka API ini, dan
 * menggabungkan part sendiri memuat seluruh file ke memori (500 MB → ±900 MB RSS). Request ditandatangani
 * SigV4 dan dikirim dengan `fetch`, tanpa SDK. Berlaku untuk S3, R2, dan MinIO (path-style).
 */
export class S3MultipartClient {
  constructor(private readonly config: S3Config) {}

  async create(key: string, contentType: string): Promise<{ uploadId: string }> {
    const response = await this.send("POST", key, { uploads: "" }, "", contentType);
    const uploadId = /<UploadId>([^<]+)<\/UploadId>/.exec(await response.text())?.[1];
    if (!uploadId) throw new Error("s3 multipart create returned no upload id");
    return { uploadId };
  }

  async uploadPart(
    key: string,
    uploadId: string,
    partNumber: number,
    body: Uint8Array,
  ): Promise<{ etag: string }> {
    const query = { partNumber: String(partNumber), uploadId };
    const response = await this.send("PUT", key, query, body);
    await response.body?.cancel();
    const etag = response.headers.get("etag")?.replaceAll('"', "");
    if (!etag) throw new Error("s3 upload part returned no etag");
    return { etag };
  }

  async complete(
    key: string,
    uploadId: string,
    parts: { partNumber: number; etag: string }[],
  ): Promise<void> {
    const xml = [...parts]
      .sort((a, b) => a.partNumber - b.partNumber)
      .map(({ partNumber, etag }) => {
        if (!ETAG.test(etag)) throw new Error("invalid multipart etag");
        return `<Part><PartNumber>${partNumber}</PartNumber><ETag>"${etag}"</ETag></Part>`;
      })
      .join("");
    const body = `<CompleteMultipartUpload>${xml}</CompleteMultipartUpload>`;
    const response = await this.send("POST", key, { uploadId }, body);
    // S3 bisa menjawab 200 lalu mengirim <Error> di body.
    const text = await response.text();
    if (text.includes("<Error")) throw new Error(`s3 multipart complete failed: ${codeOf(text)}`);
  }

  async abort(key: string, uploadId: string): Promise<void> {
    const response = await this.send("DELETE", key, { uploadId }, "");
    await response.body?.cancel();
  }

  private async send(
    method: "POST" | "PUT" | "DELETE",
    key: string,
    query: Record<string, string>,
    body: Uint8Array | string,
    contentType?: string,
  ): Promise<Response> {
    const { accessKeyId, secretAccessKey, region, bucket } = this.config;
    const endpoint = new URL(this.config.endpoint);
    const path = `${endpoint.pathname.replace(/\/+$/, "")}/${bucket}/${key.split("/").map(encode).join("/")}`;
    const search = Object.entries(query)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([name, value]) => `${encode(name)}=${encode(value)}`)
      .join("&");
    const timestamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
    const day = timestamp.slice(0, 8);
    const payloadHash = sha256(body);
    const signedHeaders: [string, string][] = [
      ...(contentType ? [["content-type", contentType] as [string, string]] : []),
      ["host", endpoint.host],
      ["x-amz-content-sha256", payloadHash],
      ["x-amz-date", timestamp],
    ];
    const headerNames = signedHeaders.map(([name]) => name).join(";");
    const canonicalRequest = [
      method,
      path,
      search,
      ...signedHeaders.map(([name, value]) => `${name}:${value}`),
      "",
      headerNames,
      payloadHash,
    ].join("\n");
    const scope = `${day}/${region}/s3/aws4_request`;
    const stringToSign = ["AWS4-HMAC-SHA256", timestamp, scope, sha256(canonicalRequest)].join(
      "\n",
    );
    const signingKey = [region, "s3", "aws4_request"].reduce(
      (derived, part) => hmac(derived, part),
      hmac(`AWS4${secretAccessKey}`, day),
    );
    const signature = hmac(signingKey, stringToSign).toString("hex");

    const response = await fetch(`${endpoint.origin}${path}?${search}`, {
      method,
      body: body.length > 0 ? body : undefined,
      headers: {
        ...Object.fromEntries(signedHeaders.filter(([name]) => name !== "host")),
        Authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${headerNames}, Signature=${signature}`,
      },
    });
    if (!response.ok) {
      throw new Error(`s3 ${method} failed: ${response.status} ${codeOf(await response.text())}`);
    }
    return response;
  }
}

/** Hanya kode error S3 (mis. NoSuchUpload): body lengkapnya memuat nama bucket dan key. */
function codeOf(xml: string): string {
  return /<Code>([^<]+)<\/Code>/.exec(xml)?.[1] ?? "unknown";
}
```

**Selesai jika:**

- `bun run verify` hijau.
- `docker compose up -d`, lalu `bun run --cwd apps/backend test:integration` hijau. **Jangan** menjalankannya bersamaan dengan e2e:
  keduanya memakai database `khena_test`.

Commit: `feat(backend): multipart s3 asli dan pengenal magic byte`.

---

## 2. Tahap 2 — Media Library dan batas CSV

`putPart` dan `finishMultipart` ditaruh di file sendiri karena dipakai lagi oleh Pages di tahap 3.

1. Aturan part dan use case media:

**`apps/backend/src/application/media/media-use-cases.test.ts`**

```diff
@@ -131,7 +131,7 @@ describe("upload multipart", () => {
   it("init → part → complete menghasilkan file ready dan browse hanya menampilkan ready", async () => {
     const { uc, fakes } = setup();
     const init = await uc.multipartInit.execute(
-      { fileName: "video.mp4", mimeType: "image/png", sizeBytes: 3, path: "/" },
+      { fileName: "foto.html", mimeType: "image/png", sizeBytes: 11 * 1024 * 1024, path: "/" },
       ctx,
     );
     expect(init.partSize).toBe(10 * 1024 * 1024);
@@ -154,6 +154,8 @@ describe("upload multipart", () => {
     );
     expect(done.status).toBe("ready");
     expect(done.sizeBytes).toBe(3);
+    // Ekstensi dari tipe, bukan nama: objek .html di bucket publik akan dibuka browser sebagai halaman.
+    expect(done.objectKey).toEndWith(".png");
     expect(fakes.storage.objects.get(done.objectKey)?.body).toEqual(new Uint8Array([0x89, 1, 2]));
     expect((await uc.browse.execute({ path: "/", page: 1, limit: 20 })).files.items).toHaveLength(
       1,
@@ -178,15 +180,13 @@ describe("upload multipart", () => {
       { fileName: "a.png", mimeType: "image/png", sizeBytes: 1, path: "/" },
       ctx,
     );
-    const part = await uc.multipartPart.execute({
-      mediaId: init.mediaId,
-      partNumber: 1,
-      bytes: new Uint8Array([9]),
-    });
-    await expect(
-      uc.multipartComplete.execute({ mediaId: init.mediaId, parts: [part] }, ctx),
-    ).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });
-    expect(fakes.storage.deleted).toHaveLength(1);
+    // Isi palsu dan tipe yang berbeda dari init sama-sama ditolak di part pertama.
+    for (const bytes of [new Uint8Array([9]), new Uint8Array([0xff])]) {
+      await expect(
+        uc.multipartPart.execute({ mediaId: init.mediaId, partNumber: 1, bytes }),
+      ).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });
+    }
+    expect(fakes.storage.objects.size).toBe(0);
   });
 
   it("abort menghapus baris pending; part untuk upload yang tidak ada → 404", async () => {
```

**`apps/backend/src/application/media/multipart-upload.ts`** (file baru)

```ts
import { MULTIPART_PART_SIZE } from "../../domain/media/media";
import {
  BusinessRuleError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
} from "../../domain/shared/errors";
import type { FileStorage } from "../ports/file-storage.port";
import type { FileTypeDetector } from "../ports/file-type-detector.port";

export interface MultipartDeps {
  storage: FileStorage;
  detector: FileTypeDetector;
}

/** Upload bertahap yang sedang berjalan (media library atau Pages). */
export interface MultipartTarget {
  objectKey: string;
  uploadId: string;
  mimeType: string;
  /** Ukuran yang diumumkan saat init. */
  sizeBytes: number;
}

/**
 * Mengunggah satu part. Part pertama memuat magic byte, jadi file palsu ditolak di sini, bukan setelah
 * ratusan MB terkirim. Tipe harus SAMA dengan yang diumumkan: Content-Type objek sudah dikunci saat init.
 */
export async function putPart(
  deps: MultipartDeps,
  target: MultipartTarget,
  partNumber: number,
  bytes: Uint8Array,
): Promise<{ partNumber: number; etag: string }> {
  if (bytes.byteLength > MULTIPART_PART_SIZE) throw new PayloadTooLargeError("file too large");
  if (partNumber > Math.ceil(target.sizeBytes / MULTIPART_PART_SIZE)) {
    throw new BusinessRuleError("invalid part number");
  }
  if (partNumber === 1 && (await deps.detector.detect(bytes))?.mime !== target.mimeType) {
    throw new UnsupportedMediaTypeError("unsupported file type");
  }
  const { etag } = await deps.storage.uploadPart(
    target.objectKey,
    target.uploadId,
    partNumber,
    bytes,
  );
  return { partNumber, etag };
}

/**
 * Menggabungkan part lalu memeriksa hasilnya: client bisa melewatkan part 1 atau salah mengumumkan
 * ukuran. Objek yang tidak sah dihapus. Mengembalikan ukuran sebenarnya.
 */
export async function finishMultipart(
  deps: MultipartDeps,
  target: MultipartTarget,
  parts: { partNumber: number; etag: string }[],
  maxBytes: number,
): Promise<{ sizeBytes: number }> {
  if (parts.length === 0) throw new BusinessRuleError("no parts uploaded");
  await deps.storage.completeMultipart(target.objectKey, target.uploadId, parts);
  const { sizeBytes, head } = await readHead(deps.storage, target.objectKey);
  if (sizeBytes > maxBytes) {
    await deps.storage.delete(target.objectKey);
    throw new PayloadTooLargeError("file too large");
  }
  if ((await deps.detector.detect(head))?.mime !== target.mimeType) {
    await deps.storage.delete(target.objectKey);
    throw new UnsupportedMediaTypeError("unsupported file type");
  }
  return { sizeBytes };
}

/** Ukuran dan awal objek (cukup untuk magic byte) tanpa mengunduh semuanya. */
async function readHead(storage: FileStorage, key: string, bytes = 4100) {
  const { body, sizeBytes } = await storage.get(key);
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < bytes) {
    const { value, done } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    total += value.byteLength;
  }
  await reader.cancel();
  const head = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    head.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { sizeBytes, head };
}
```

**`apps/backend/src/application/media/upload-use-cases.ts`**

```diff
@@ -3,7 +3,7 @@ import type { FolderRepository } from "../../domain/media/folder.repository";
 import {
   buildObjectKey,
   deriveMediaType,
-  extensionOf,
+  extensionForMime,
   isAllowedMediaMime,
   type MediaFile,
   MULTIPART_PART_SIZE,
@@ -11,7 +11,6 @@ import {
 } from "../../domain/media/media";
 import type { MediaRepository } from "../../domain/media/media.repository";
 import {
-  BusinessRuleError,
   NotFoundError,
   PayloadTooLargeError,
   UnsupportedMediaTypeError,
@@ -24,6 +23,7 @@ import type { AppLogger } from "../ports/logger.port";
 import type { ActionContext } from "../shared/action-context";
 import type { UseCase } from "../shared/use-case";
 import { resolveFolder } from "./folder-use-cases";
+import { finishMultipart, type MultipartDeps, putPart } from "./multipart-upload";
 
 /** Klaim client (image/jpg vs image/jpeg) hanya dibandingkan kategorinya dengan hasil deteksi. */
 function assertSameCategory(claimed: string, detected: string): void {
@@ -130,7 +130,7 @@ export class MultipartInitUseCase implements UseCase<MultipartInitInput, Multipa
     }
     const folder = await resolveFolder(this.deps.folders, input.path);
     const id = this.deps.ids.next();
-    const extension = extensionOf(input.fileName);
+    const extension = extensionForMime(input.mimeType);
     const key = buildObjectKey(id, extension, this.deps.clock.now());
     const { uploadId } = await this.deps.storage.createMultipart(key, input.mimeType);
     const fileName = sanitizeFileName(input.fileName);
@@ -179,19 +179,11 @@ export class MultipartPartUseCase
 {
   readonly name = "media.file.multipart_part";
 
-  constructor(private readonly deps: { media: MediaRepository; storage: FileStorage }) {}
+  constructor(private readonly deps: MultipartDeps & { media: MediaRepository }) {}
 
   async execute(input: MultipartPartInput) {
     const file = await loadPending(this.deps.media, input.mediaId);
-    if (input.bytes.byteLength > MULTIPART_PART_SIZE)
-      throw new PayloadTooLargeError("file too large");
-    const { etag } = await this.deps.storage.uploadPart(
-      file.objectKey,
-      file.uploadId,
-      input.partNumber,
-      input.bytes,
-    );
-    return { partNumber: input.partNumber, etag };
+    return putPart(this.deps, file, input.partNumber, input.bytes);
   }
 }
 
@@ -200,66 +192,27 @@ export interface MultipartCompleteInput {
   parts: { partNumber: number; etag: string }[];
 }
 
-/** Ambil awal objek (cukup untuk magic bytes) dari storage. */
-async function readHead(storage: FileStorage, key: string, bytes = 4100): Promise<Uint8Array> {
-  const { body } = await storage.get(key);
-  const reader = body.getReader();
-  const chunks: Uint8Array[] = [];
-  let total = 0;
-  while (total < bytes) {
-    const { value, done } = await reader.read();
-    if (done || !value) break;
-    chunks.push(value);
-    total += value.byteLength;
-  }
-  await reader.cancel();
-  const merged = new Uint8Array(total);
-  let offset = 0;
-  for (const chunk of chunks) {
-    merged.set(chunk, offset);
-    offset += chunk.byteLength;
-  }
-  return merged;
-}
-
 export class MultipartCompleteUseCase implements UseCase<MultipartCompleteInput, MediaFile> {
   readonly name = "media.file.multipart_complete";
 
   constructor(
-    private readonly deps: {
+    private readonly deps: MultipartDeps & {
       media: MediaRepository;
-      storage: FileStorage;
-      detector: FileTypeDetector;
       limits: { maxMultipartUploadBytes: number };
     },
   ) {}
 
   async execute(input: MultipartCompleteInput, ctx: ActionContext): Promise<MediaFile> {
     const file = await loadPending(this.deps.media, input.mediaId);
-    if (input.parts.length === 0) throw new BusinessRuleError("no parts uploaded");
-    await this.deps.storage.completeMultipart(file.objectKey, file.uploadId, input.parts);
-
-    const head = await this.deps.storage.head(file.objectKey);
-    const detected = await this.deps.detector.detect(
-      await readHead(this.deps.storage, file.objectKey),
+    const { sizeBytes } = await finishMultipart(
+      this.deps,
+      file,
+      input.parts,
+      this.deps.limits.maxMultipartUploadBytes,
     );
-    const sizeBytes = head?.sizeBytes ?? file.sizeBytes;
-    const invalid =
-      !detected ||
-      !isAllowedMediaMime(detected.mime) ||
-      detected.mime.split("/")[0] !== file.mimeType.split("/")[0] ||
-      sizeBytes > this.deps.limits.maxMultipartUploadBytes;
-    if (invalid) {
-      await this.deps.storage.delete(file.objectKey);
-      await this.deps.media.softDelete(file.id, ctx.actor);
-      if (sizeBytes > this.deps.limits.maxMultipartUploadBytes) {
-        throw new PayloadTooLargeError("file too large");
-      }
-      throw new UnsupportedMediaTypeError("unsupported file type");
-    }
     return this.deps.media.update(
       file.id,
-      { status: "ready", uploadId: null, sizeBytes, mimeType: detected.mime },
+      { status: "ready", uploadId: null, sizeBytes },
       ctx.actor,
     );
   }
```

**`apps/backend/src/domain/media/media.ts`**

```diff
@@ -78,13 +78,20 @@ export function sanitizeFileName(fileName: string): string {
   return cleaned === "" ? "file" : cleaned;
 }
 
-export function extensionOf(fileName: string): string | null {
-  const dot = fileName.lastIndexOf(".");
-  if (dot <= 0 || dot === fileName.length - 1) return null;
-  return fileName
-    .slice(dot + 1)
-    .toLowerCase()
-    .slice(0, 10);
+const EXTENSIONS: Record<string, string> = {
+  "image/jpeg": "jpg",
+  "image/png": "png",
+  "image/gif": "gif",
+  "image/webp": "webp",
+  "application/pdf": "pdf",
+  "video/mp4": "mp4",
+};
+
+/** Ekstensi dari tipe file, BUKAN dari nama kiriman client: "foto.html" tidak boleh menjadi objek .html. */
+export function extensionForMime(mime: string): string {
+  const extension = EXTENSIONS[mime];
+  if (!extension) throw new BusinessRuleError("unsupported file type");
+  return extension;
 }
 
 /** media/<yyyy>/<mm>/<id>.<ext>: tidak bergantung folder. */
```

2. `MultipartPartUseCase` sekarang butuh `detector`. Di **dua** file ini cukup satu baris:

**`apps/backend/src/container.ts`**

```diff
@@ -1016,7 +1016,7 @@ export async function createContainer(
       deleteFolder: new DeleteFolderUseCase({ folders: repos.folders, uow }),
       uploadDirect: new UploadDirectUseCase(mediaUploadDeps),
       multipartInit: new MultipartInitUseCase(mediaUploadDeps),
-      multipartPart: new MultipartPartUseCase({ media: repos.media, storage }),
+      multipartPart: new MultipartPartUseCase({ media: repos.media, storage, detector }),
       multipartComplete: new MultipartCompleteUseCase({
         media: repos.media,
         storage,
```

**`apps/backend/tests/helpers/test-container.ts`**

```diff
@@ -811,7 +811,7 @@ export function createTestContainer(overrides: TestContainerOverrides = {}) {
         deleteFolder: new DeleteFolderUseCase({ folders: access.folders, uow }),
         uploadDirect: new UploadDirectUseCase(mediaUploadDeps),
         multipartInit: new MultipartInitUseCase(mediaUploadDeps),
-        multipartPart: new MultipartPartUseCase({ media: access.media, storage }),
+        multipartPart: new MultipartPartUseCase({ media: access.media, storage, detector }),
         multipartComplete: new MultipartCompleteUseCase({
           media: access.media,
           storage,
```

3. Batas CSV di backend:

**`apps/backend/src/presentation/http/app.channels.test.ts`**

```diff
@@ -171,6 +171,13 @@ describe("/api/admin/marketplace", () => {
     expect(await json("GET", "/marketplace/stats")).toMatchObject({ res: { status: 200 } });
   });
 
+  it("import CSV di atas 10 MB → 413 sebelum dibaca", async () => {
+    const { call } = setup(["marketplace.create"]);
+    const form = new FormData();
+    form.append("file", new File([new Uint8Array(10 * 1024 * 1024 + 1)], "orders.csv"));
+    expect((await call("POST", "/marketplace/import", form, true)).status).toBe(413);
+  });
+
   it("RBAC: create/read/delete dipisah", async () => {
     const readOnly = setup(["marketplace.read"]);
     expect((await readOnly.json("POST", "/marketplace/log", logBody)).res.status).toBe(403);
```

**`apps/backend/src/presentation/http/modules/catalog/admin-product.controller.ts`**

```diff
@@ -23,6 +23,7 @@ import {
   productStatusSchema,
   searchQuery,
 } from "./catalog.schemas";
+import { readCsvUpload } from "./csv-upload";
 import {
   toAdminProductDetailDto,
   toAdminProductListItemDto,
@@ -128,7 +129,7 @@ export const adminProductController = (c: Container) => {
         const summary = await runAction(
           c.logger,
           uc.importProductsCsv,
-          await body.file.text(),
+          await readCsvUpload(body.file),
           contextOf(request),
         );
         return { data: summary };
```

**`apps/backend/src/presentation/http/modules/catalog/admin-stock.controller.ts`**

```diff
@@ -20,6 +20,7 @@ import {
   toListBody,
   toPageQuery,
 } from "../../schemas/common";
+import { readCsvUpload } from "./csv-upload";
 
 const nullableString = t.Union([t.String(), t.Null()]);
 
@@ -128,7 +129,7 @@ export const adminStockController = (c: Container) => {
           const data = await runAction(
             c.logger,
             uc.bulkAdjust,
-            await body.file.text(),
+            await readCsvUpload(body.file),
             contextOf(request),
           );
           return { data };
```

**`apps/backend/src/presentation/http/modules/catalog/csv-upload.ts`** (file baru)

```ts
import { PayloadTooLargeError } from "../../../../domain/shared/errors";

/** CSV dibaca utuh di memori dan diproses sekaligus, jadi batasnya jauh di bawah upload lain (K72). */
const MAX_CSV_BYTES = 10 * 1024 * 1024;

export async function readCsvUpload(file: File): Promise<string> {
  if (file.size > MAX_CSV_BYTES) throw new PayloadTooLargeError("file too large");
  return file.text();
}
```

**`apps/backend/src/presentation/http/modules/order/channel.controllers.ts`**

```diff
@@ -12,6 +12,7 @@ import {
   toPageQuery,
 } from "../../schemas/common";
 import { idParams } from "../access/access.schemas";
+import { readCsvUpload } from "../catalog/csv-upload";
 import {
   createPosOrderBody,
   deliveryDaySchema,
@@ -196,7 +197,7 @@ export const adminMarketplaceController = (c: Container) => {
           data: await runAction(
             c.logger,
             uc.importCsv,
-            { text: await body.file.text() },
+            { text: await readCsvUpload(body.file) },
             contextOf(request),
           ),
         }),
```

**Selesai jika:** `bun run verify` hijau. Commit: `feat(backend): periksa magic byte per upload dan batasi csv 10 mb`.

---

## 3. Tahap 3 — Upload bertahap untuk Pages (backend)

1. Domain dan skema. Baris `page_uploads` hanya hidup dari mulai upload sampai Save:

**`apps/backend/src/domain/cms/page-upload.repository.ts`** (file baru)

```ts
import type { Actor } from "../shared/actor";
import type { PageUploadFile } from "./page-upload";

export type NewPageUpload = Pick<
  PageUploadFile,
  "id" | "objectKey" | "uploadId" | "mimeType" | "sizeBytes"
>;

/** Baris hanya hidup di antara mulai upload dan Save; setelah itu di-soft delete. */
export interface PageUploadRepository {
  findById(id: string): Promise<PageUploadFile | null>;
  /** Status awal selalu `pending`. */
  create(data: NewPageUpload, actor: Actor): Promise<PageUploadFile>;
  markReady(id: string, sizeBytes: number, actor: Actor): Promise<PageUploadFile>;
  softDelete(id: string, actor: Actor): Promise<void>;
}
```

**`apps/backend/src/domain/cms/page-upload.ts`** (file baru)

```ts
import type { AuditInfo } from "../shared/audit";

/** Penanda di dalam `data` yang dikirim admin: file yang sudah diunggah bertahap, `@upload:<id>`. */
export const UPLOAD_MARKER = "@upload:";

/** File Pages yang diunggah bertahap dan belum dipakai section mana pun (K71). */
export interface PageUploadFile extends AuditInfo {
  id: string;
  objectKey: string;
  uploadId: string;
  mimeType: string;
  sizeBytes: number;
  status: "pending" | "ready";
}
```

**`apps/backend/src/domain/cms/page.ts`**

```diff
@@ -1,5 +1,6 @@
 import { PAGE_SECTIONS, type PageStatus } from "@khena/shared";
 import { BusinessRuleError } from "../shared/errors";
+import { UPLOAD_MARKER } from "./page-upload";
 
 export interface Page {
   id: string;
@@ -56,8 +57,17 @@ export function maxBytesFor(page: string, section: string, mime: string): number
   return null;
 }
 
+/** Upload bertahap (K71): gambar di semua section, PDF hanya di manual perakitan. Katalog lewat satu request (K70). */
+export function allowsChunkedUpload(page: string, section: string, mime: string): boolean {
+  return !isCatalogueFile(page, section) && maxBytesFor(page, section, mime) !== null;
+}
+
+export function pageObjectPrefix(page: string, section: string): string {
+  return `pages/${page}/${section}/`;
+}
+
 export function pageObjectKey(page: string, section: string, id: string, ext: string): string {
-  return `pages/${page}/${section}/${id}.${ext}`;
+  return `${pageObjectPrefix(page, section)}${id}.${ext}`;
 }
 
 /** Menerapkan `fn` ke setiap string di dalam JSON (objek/array bersarang), mengembalikan salinan. */
@@ -86,6 +96,26 @@ export function collectFileMarkers(data: unknown): string[] {
   return found;
 }
 
+/** Id upload bertahap yang dirujuk `data` lewat `@upload:<id>`, unik, urut kemunculan. */
+export function collectUploadIds(data: unknown): string[] {
+  const found = new Set<string>();
+  mapStrings(data, (s) => {
+    if (s.startsWith(UPLOAD_MARKER)) found.add(s.slice(UPLOAD_MARKER.length));
+    return s;
+  });
+  return [...found];
+}
+
+/** `@upload:<id>` → `storage:<objectKey>`. */
+export function replaceUploadMarkers(data: unknown, keys: ReadonlyMap<string, string>): unknown {
+  return mapStrings(data, (s) => {
+    if (!s.startsWith(UPLOAD_MARKER)) return s;
+    const key = keys.get(s.slice(UPLOAD_MARKER.length));
+    if (!key) throw new BusinessRuleError("upload not found");
+    return `${STORAGE_MARKER}${key}`;
+  });
+}
+
 /** `@file:<nama>` → `storage:<objectKey>` memakai peta hasil upload. */
 export function replaceFileMarkers(data: unknown, keys: ReadonlyMap<string, string>): unknown {
   return mapStrings(data, (s) => {
```

**`apps/backend/src/infrastructure/db/schema/cms.ts`**

```diff
@@ -1,6 +1,15 @@
 import type { PageStatus } from "@khena/shared";
 import { sql } from "drizzle-orm";
-import { jsonb, pgTable, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
+import {
+  bigint,
+  index,
+  jsonb,
+  pgTable,
+  text,
+  uniqueIndex,
+  uuid,
+  varchar,
+} from "drizzle-orm/pg-core";
 import { auditColumns } from "./audit-columns";
 
 /**
@@ -23,3 +32,19 @@ export const pages = pgTable(
       .where(sql`${t.deletedAt} is null`),
   ],
 );
+
+/** File Pages yang sedang/sudah diunggah bertahap tetapi belum dipakai section (K71). */
+export const pageUploads = pgTable(
+  "page_uploads",
+  {
+    id: uuid("id").primaryKey(),
+    objectKey: varchar("object_key", { length: 500 }).notNull(),
+    /** Id multipart milik storage; panjangnya tidak dijamin penyedia. */
+    uploadId: text("upload_id").notNull(),
+    mimeType: varchar("mime_type", { length: 100 }).notNull(),
+    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
+    status: varchar("status", { length: 30 }).notNull().$type<"pending" | "ready">(),
+    ...auditColumns,
+  },
+  (t) => [index("page_uploads_deleted_at_idx").on(t.deletedAt)],
+);
```

2. Buat migrasinya dengan `bun run --cwd apps/backend db:generate --name page_uploads`. Hasilnya **satu** file baru
   `00NN_page_uploads.sql` yang hanya berisi `CREATE TABLE "page_uploads"` dan `CREATE INDEX "page_uploads_deleted_at_idx"`. Kalau ada
   perintah lain di dalamnya, berhenti dan tanya. Terapkan dengan `bun run --cwd apps/backend db:migrate`.
3. Repository, fake, dan pendaftarannya:

**`apps/backend/src/application/ports/unit-of-work.port.ts`**

```diff
@@ -20,6 +20,7 @@ import type { RoomTypeRepository } from "../../domain/catalog/room-type.reposito
 import type { StockRepository } from "../../domain/catalog/stock.repository";
 import type { VariantRepository } from "../../domain/catalog/variant.repository";
 import type { PageRepository } from "../../domain/cms/page.repository";
+import type { PageUploadRepository } from "../../domain/cms/page-upload.repository";
 import type { CollectionRepository } from "../../domain/collection/collection.repository";
 import type { CustomerRepository } from "../../domain/customer/customer.repository";
 import type { DiscountRepository } from "../../domain/discount/discount.repository";
@@ -69,6 +70,7 @@ export interface Repositories {
   customers: CustomerRepository;
   discounts: DiscountRepository;
   pages: PageRepository;
+  pageUploads: PageUploadRepository;
   departments: DepartmentRepository;
   employmentTypes: EmploymentTypeRepository;
   jobs: JobRepository;
```

**`apps/backend/src/infrastructure/db/repositories/drizzle-page-upload.repository.int.test.ts`** (file baru)

```ts
import { afterAll, describe, expect, it } from "bun:test";
import { createIntegrationContext } from "../../../../tests/helpers/int-context";

const { repos, pool, actor } = createIntegrationContext();
afterAll(() => pool.end());

describe("DrizzlePageUploadRepository", () => {
  it("pending → ready → soft delete tidak terbaca lagi", async () => {
    const id = crypto.randomUUID();
    const data = {
      id,
      objectKey: `pages/home/mainHero/${id}.png`,
      uploadId: "u".repeat(600),
      mimeType: "image/png",
      sizeBytes: 500 * 1024 * 1024,
    };
    expect(await repos.pageUploads.create(data, actor)).toMatchObject({
      status: "pending",
      createdBy: "system",
    });
    expect(await repos.pageUploads.markReady(id, 123, actor)).toMatchObject({
      status: "ready",
      sizeBytes: 123,
    });
    await repos.pageUploads.softDelete(id, actor);
    expect(await repos.pageUploads.findById(id)).toBeNull();
    const error = await repos.pageUploads.markReady(id, 1, actor).catch((e: unknown) => e);
    expect(error).toMatchObject({ code: "NOT_FOUND" });
  });
});
```

**`apps/backend/src/infrastructure/db/repositories/drizzle-page-upload.repository.ts`** (file baru)

```ts
import { and, eq } from "drizzle-orm";
import type { PageUploadFile } from "../../../domain/cms/page-upload";
import type {
  NewPageUpload,
  PageUploadRepository,
} from "../../../domain/cms/page-upload.repository";
import type { Actor } from "../../../domain/shared/actor";
import { NotFoundError } from "../../../domain/shared/errors";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { notDeleted } from "../query-helpers";
import { pageUploads } from "../schema";

export class DrizzlePageUploadRepository implements PageUploadRepository {
  constructor(private readonly db: DbExecutor) {}

  async findById(id: string): Promise<PageUploadFile | null> {
    const [row] = await this.db
      .select()
      .from(pageUploads)
      .where(and(eq(pageUploads.id, id), notDeleted(pageUploads)))
      .limit(1);
    return row ?? null;
  }

  async create(data: NewPageUpload, actor: Actor): Promise<PageUploadFile> {
    const [row] = await this.db
      .insert(pageUploads)
      .values({ ...data, status: "pending", ...auditInsert(actor) })
      .returning();
    if (!row) throw new Error("insert page upload returned no row");
    return row;
  }

  async markReady(id: string, sizeBytes: number, actor: Actor): Promise<PageUploadFile> {
    const [row] = await this.db
      .update(pageUploads)
      .set({ status: "ready", sizeBytes, ...auditUpdate(actor) })
      .where(and(eq(pageUploads.id, id), notDeleted(pageUploads)))
      .returning();
    if (!row) throw new NotFoundError("upload not found");
    return row;
  }

  async softDelete(id: string, actor: Actor): Promise<void> {
    await this.db
      .update(pageUploads)
      .set(auditDelete(actor))
      .where(and(eq(pageUploads.id, id), notDeleted(pageUploads)));
  }
}
```

**`apps/backend/src/infrastructure/db/repositories/index.ts`**

```diff
@@ -22,6 +22,7 @@ import { DrizzleNewsletterRepository } from "./drizzle-newsletter.repository";
 import { DrizzleNotificationRepository } from "./drizzle-notification.repository";
 import { DrizzleOrderRepository } from "./drizzle-order.repository";
 import { DrizzlePageRepository } from "./drizzle-page.repository";
+import { DrizzlePageUploadRepository } from "./drizzle-page-upload.repository";
 import { DrizzlePermissionRepository } from "./drizzle-permission.repository";
 import { DrizzleProductRepository } from "./drizzle-product.repository";
 import { DrizzleProductImageRepository } from "./drizzle-product-image.repository";
@@ -72,6 +73,7 @@ export function createRepositories(
     customers: new DrizzleCustomerRepository(executor),
     discounts: new DrizzleDiscountRepository(executor),
     pages: new DrizzlePageRepository(executor),
+    pageUploads: new DrizzlePageUploadRepository(executor),
     departments: new DrizzleDepartmentRepository(executor),
     employmentTypes: new DrizzleEmploymentTypeRepository(executor),
     jobs: new DrizzleJobRepository(executor),
```

**`apps/backend/tests/fakes/in-memory-page-upload.repository.ts`** (file baru)

```ts
import type { PageUploadFile } from "../../src/domain/cms/page-upload";
import type {
  NewPageUpload,
  PageUploadRepository,
} from "../../src/domain/cms/page-upload.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { NotFoundError } from "../../src/domain/shared/errors";

export class InMemoryPageUploadRepository implements PageUploadRepository {
  readonly rows: (PageUploadFile & { deleted: boolean })[] = [];

  async findById(id: string) {
    return this.rows.find((row) => row.id === id && !row.deleted) ?? null;
  }

  async create(data: NewPageUpload, actor: Actor) {
    const by = actorToAuditString(actor);
    const at = new Date("2026-12-01T00:00:00.000Z");
    const row = {
      ...data,
      status: "pending" as const,
      deleted: false,
      createdAt: at,
      createdBy: by,
      updatedAt: at,
      updatedBy: by,
    };
    this.rows.push(row);
    return row;
  }

  async markReady(id: string, sizeBytes: number, actor: Actor) {
    const row = this.rows.find((item) => item.id === id && !item.deleted);
    if (!row) throw new NotFoundError("upload not found");
    Object.assign(row, { status: "ready", sizeBytes, updatedBy: actorToAuditString(actor) });
    return row;
  }

  async softDelete(id: string) {
    const row = this.rows.find((item) => item.id === id);
    if (row) row.deleted = true;
  }
}
```

**`apps/backend/tests/helpers/fake-access.ts`**

```diff
@@ -30,6 +30,7 @@ import {
   InMemoryOrderRepository,
 } from "../fakes/in-memory-order.repository";
 import { InMemoryPageRepository } from "../fakes/in-memory-page.repository";
+import { InMemoryPageUploadRepository } from "../fakes/in-memory-page-upload.repository";
 import { InMemoryPermissionRepository } from "../fakes/in-memory-permission.repository";
 import { InMemoryProductRepository } from "../fakes/in-memory-product.repository";
 import { InMemoryProductImageRepository } from "../fakes/in-memory-product-image.repository";
@@ -70,6 +71,7 @@ export function createFakeAccess(options: { syncedPermissions?: boolean } = {})
   const discounts = new InMemoryDiscountRepository(catalogStore, customers, orders);
   const invoiceSequences = new InMemoryInvoiceSequenceRepository();
   const pages = new InMemoryPageRepository();
+  const pageUploads = new InMemoryPageUploadRepository();
   const departments = new InMemoryNamedRefRepository();
   const employmentTypes = new InMemoryNamedRefRepository();
   const jobs = new InMemoryJobRepository(departments, employmentTypes);
@@ -111,6 +113,7 @@ export function createFakeAccess(options: { syncedPermissions?: boolean } = {})
     customers,
     discounts,
     pages,
+    pageUploads,
     departments,
     employmentTypes,
     jobs,
@@ -165,6 +168,7 @@ export function createFakeAccess(options: { syncedPermissions?: boolean } = {})
     customers,
     discounts,
     pages,
+    pageUploads,
     departments,
     employmentTypes,
     jobs,
```

4. Use case. Yang perlu dijaga: upload hanya boleh dipakai section yang sama dengan saat `init`, dan barisnya ditutup setelah Save
   supaya `abort` tidak bisa menghapus gambar yang sudah tampil di storefront:

**`apps/backend/src/application/cms/catalogue-file.test.ts`**

```diff
@@ -6,6 +6,7 @@ import { FakeFileTypeDetector } from "../../../tests/fakes/fake-file-type-detect
 import { InMemoryFileStorage } from "../../../tests/fakes/in-memory-file-storage";
 import { InMemoryLogger } from "../../../tests/fakes/in-memory-logger";
 import { InMemoryPageRepository } from "../../../tests/fakes/in-memory-page.repository";
+import { InMemoryPageUploadRepository } from "../../../tests/fakes/in-memory-page-upload.repository";
 import { adminCtx } from "../../../tests/helpers/contexts";
 import { PdfLibInspector } from "../../infrastructure/pdf/pdf-lib-inspector";
 import { CreatePageUseCase, ListPublicPagesUseCase, UpdatePageUseCase } from "./page-use-cases";
@@ -21,6 +22,7 @@ function setup() {
   const deps = {
     pages,
     storage,
+    uploads: new InMemoryPageUploadRepository(),
     detector: new FakeFileTypeDetector(),
     ids: { next: () => crypto.randomUUID() },
     logger: new InMemoryLogger(),
```

**`apps/backend/src/application/cms/page-upload-use-cases.test.ts`** (file baru)

```ts
import { describe, expect, it } from "bun:test";
import { adminCtx } from "../../../tests/helpers/contexts";
import { createTestContainer } from "../../../tests/helpers/test-container";

const MB = 1024 * 1024;
const PNG = new Uint8Array([0x89, 1, 2]);
const ctx = adminCtx();
const hero = (url: string) =>
  JSON.stringify({
    eyebrow: "",
    headline: "h",
    image: { url, alt: "a" },
    ctaLabel: "",
    ctaHref: "",
  });

function setup() {
  const { useCases, fakes } = createTestContainer();
  const uc = useCases.cms;
  const init = (over: Record<string, unknown> = {}) =>
    uc.initUpload.execute(
      { page: "home", section: "mainHero", mimeType: "image/png", sizeBytes: 3, ...over },
      ctx,
    );
  /** Upload selesai, siap dirujuk section. */
  const ready = async (bytes = PNG) => {
    const { uploadId } = await init();
    const part = await uc.putUploadPart.execute({ id: uploadId, partNumber: 1, bytes });
    await uc.completeUpload.execute({ id: uploadId, parts: [part] }, ctx);
    return uploadId;
  };
  const save = (data: string, section = "mainHero") =>
    uc.createPage.execute({ page: "home", section, status: "draft", data, files: [] }, ctx);
  return { uc, fakes, init, ready, save, uploads: fakes.access.pageUploads.rows };
}

describe("cms.page_upload.init", () => {
  it("mencatat upload pending; ekstensi dan Content-Type dari tipe, id storage tidak dikirim", async () => {
    const s = setup();
    const { uploadId, partSize } = await s.init();
    expect(partSize).toBe(10 * MB);
    expect(s.uploads[0]).toMatchObject({
      id: uploadId,
      status: "pending",
      objectKey: `pages/home/mainHero/${uploadId}.png`,
      createdBy: "admin:admin-1",
    });
    expect(s.uploads[0]?.uploadId).not.toBe(uploadId);
  });

  it("menolak section tidak dikenal, tipe salah, katalog, dan ukuran di atas 500 MB", async () => {
    const s = setup();
    await expect(s.init({ section: "tidak-ada" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    for (const over of [
      { mimeType: "text/html" },
      { mimeType: "application/pdf" },
      { page: "catalogue", section: "file", mimeType: "application/pdf" },
    ]) {
      await expect(s.init(over)).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });
    }
    await s.init({ sizeBytes: 500 * MB });
    await expect(s.init({ sizeBytes: 500 * MB + 1 })).rejects.toMatchObject({
      code: "PAYLOAD_TOO_LARGE",
    });
  });
});

describe("cms.page_upload.part / complete", () => {
  it("part pertama dengan isi palsu ditolak sebelum disimpan", async () => {
    const s = setup();
    const { uploadId } = await s.init();
    for (const bytes of [new Uint8Array([1, 2, 3]), new Uint8Array([0xff, 1, 2])]) {
      await expect(
        s.uc.putUploadPart.execute({ id: uploadId, partNumber: 1, bytes }),
      ).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });
    }
  });

  it("menolak part di luar ukuran yang diumumkan dan part lebih dari 10 MB", async () => {
    const s = setup();
    const { uploadId } = await s.init();
    await expect(
      s.uc.putUploadPart.execute({ id: uploadId, partNumber: 2, bytes: PNG }),
    ).rejects.toMatchObject({ message: "invalid part number" });
    await expect(
      s.uc.putUploadPart.execute({
        id: uploadId,
        partNumber: 1,
        bytes: new Uint8Array(10 * MB + 1),
      }),
    ).rejects.toMatchObject({ code: "PAYLOAD_TOO_LARGE" });
  });

  it("client yang melewatkan part 1 tetap tertangkap saat complete dan objeknya dihapus", async () => {
    const s = setup();
    const { uploadId } = await s.init({ sizeBytes: 11 * MB });
    const part = await s.uc.putUploadPart.execute({
      id: uploadId,
      partNumber: 2,
      bytes: new Uint8Array([1, 2]),
    });
    await expect(
      s.uc.completeUpload.execute({ id: uploadId, parts: [part] }, ctx),
    ).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });
    expect(s.fakes.storage.objects.size).toBe(0);
  });
});

describe("cms.page_upload dipakai section", () => {
  it("@upload:<id> tersimpan sebagai storage key, lalu upload ditutup sehingga tidak bisa dibatalkan", async () => {
    const s = setup();
    const id = await s.ready();
    const page = await s.save(hero(`@upload:${id}`));
    expect(page.data).toMatchObject({
      image: { url: `http://storage.test/pages/home/mainHero/${id}.png` },
    });
    expect(s.uploads[0]?.deleted).toBe(true);
    await expect(s.uc.abortUpload.execute({ id }, ctx)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(s.fakes.storage.objects.size).toBe(1);
  });

  it("menolak upload yang belum selesai, tidak dikenal, atau milik section lain", async () => {
    const s = setup();
    const { uploadId } = await s.init();
    const id = await s.ready();
    for (const attempt of [
      () => s.save(hero(`@upload:${uploadId}`)),
      () => s.save(hero(`@upload:${crypto.randomUUID()}`)),
      () => s.save(hero(`@upload:${id}`), "bottomHero"),
    ]) {
      await expect(attempt()).rejects.toMatchObject({ message: "upload not found" });
    }
  });

  it("abort membuang upload berjalan maupun file selesai yang tidak jadi dipakai", async () => {
    const s = setup();
    const { uploadId } = await s.init();
    await s.uc.abortUpload.execute({ id: uploadId }, ctx);
    const id = await s.ready();
    await s.uc.abortUpload.execute({ id }, ctx);
    expect(s.uploads.every((row) => row.deleted)).toBe(true);
    expect(s.fakes.storage.objects.size).toBe(0);
  });
});
```

**`apps/backend/src/application/cms/page-upload-use-cases.ts`** (file baru)

```ts
import { allowsChunkedUpload, assertKnownPageSection, pageObjectKey } from "../../domain/cms/page";
import type { PageUploadFile } from "../../domain/cms/page-upload";
import type { PageUploadRepository } from "../../domain/cms/page-upload.repository";
import { extensionForMime, MULTIPART_PART_SIZE } from "../../domain/media/media";
import {
  NotFoundError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
} from "../../domain/shared/errors";
import { finishMultipart, type MultipartDeps, putPart } from "../media/multipart-upload";
import type { IdGenerator } from "../ports/id-generator.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

interface Deps extends MultipartDeps {
  uploads: PageUploadRepository;
  ids: IdGenerator;
  limits: { maxMultipartUploadBytes: number };
}

async function loadUpload(
  uploads: PageUploadRepository,
  id: string,
  status?: PageUploadFile["status"],
): Promise<PageUploadFile> {
  const upload = await uploads.findById(id);
  if (!upload || (status && upload.status !== status)) throw new NotFoundError("upload not found");
  return upload;
}

export interface PageUploadInitInput {
  page: string;
  section: string;
  mimeType: string;
  sizeBytes: number;
}

export class InitPageUploadUseCase
  implements UseCase<PageUploadInitInput, { uploadId: string; partSize: number }>
{
  readonly name = "cms.page_upload.init";
  constructor(private readonly deps: Deps) {}

  async execute(input: PageUploadInitInput, ctx: ActionContext) {
    assertKnownPageSection(input.page, input.section);
    if (!allowsChunkedUpload(input.page, input.section, input.mimeType)) {
      throw new UnsupportedMediaTypeError("unsupported file type");
    }
    if (input.sizeBytes > this.deps.limits.maxMultipartUploadBytes) {
      throw new PayloadTooLargeError("file too large");
    }
    const id = this.deps.ids.next();
    const extension = extensionForMime(input.mimeType);
    const objectKey = pageObjectKey(input.page, input.section, id, extension);
    const { uploadId } = await this.deps.storage.createMultipart(objectKey, input.mimeType);
    await this.deps.uploads.create(
      { id, objectKey, uploadId, mimeType: input.mimeType, sizeBytes: input.sizeBytes },
      ctx.actor,
    );
    // `uploadId` milik storage tidak dikirim ke client: yang dipakai client adalah id baris.
    return { uploadId: id, partSize: MULTIPART_PART_SIZE };
  }
}

export class PutPageUploadPartUseCase
  implements
    UseCase<
      { id: string; partNumber: number; bytes: Uint8Array },
      { partNumber: number; etag: string }
    >
{
  readonly name = "cms.page_upload.part";
  constructor(private readonly deps: Pick<Deps, "uploads" | "storage" | "detector">) {}

  async execute(input: { id: string; partNumber: number; bytes: Uint8Array }) {
    const upload = await loadUpload(this.deps.uploads, input.id, "pending");
    return putPart(this.deps, upload, input.partNumber, input.bytes);
  }
}

export class CompletePageUploadUseCase
  implements UseCase<{ id: string; parts: { partNumber: number; etag: string }[] }, { id: string }>
{
  readonly name = "cms.page_upload.complete";
  constructor(private readonly deps: Deps) {}

  async execute(
    input: { id: string; parts: { partNumber: number; etag: string }[] },
    ctx: ActionContext,
  ) {
    const upload = await loadUpload(this.deps.uploads, input.id, "pending");
    const { sizeBytes } = await finishMultipart(
      this.deps,
      upload,
      input.parts,
      this.deps.limits.maxMultipartUploadBytes,
    );
    await this.deps.uploads.markReady(upload.id, sizeBytes, ctx.actor);
    return { id: upload.id };
  }
}

/**
 * Membatalkan upload yang sedang berjalan, atau membuang file yang sudah selesai tetapi Save-nya gagal.
 * File yang sudah dipakai section tidak bisa dibuang lewat sini: barisnya sudah di-soft delete saat Save.
 */
export class AbortPageUploadUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "cms.page_upload.abort";
  constructor(private readonly deps: Pick<Deps, "uploads" | "storage">) {}

  async execute(input: { id: string }, ctx: ActionContext) {
    const upload = await loadUpload(this.deps.uploads, input.id);
    if (upload.status === "pending") {
      await this.deps.storage.abortMultipart(upload.objectKey, upload.uploadId);
    } else {
      await this.deps.storage.delete(upload.objectKey);
    }
    await this.deps.uploads.softDelete(upload.id, ctx.actor);
    return { id: upload.id };
  }
}
```

**`apps/backend/src/application/cms/page-use-cases.test.ts`**

```diff
@@ -4,6 +4,7 @@ import { FakeFileTypeDetector } from "../../../tests/fakes/fake-file-type-detect
 import { InMemoryFileStorage } from "../../../tests/fakes/in-memory-file-storage";
 import { InMemoryLogger } from "../../../tests/fakes/in-memory-logger";
 import { InMemoryPageRepository } from "../../../tests/fakes/in-memory-page.repository";
+import { InMemoryPageUploadRepository } from "../../../tests/fakes/in-memory-page-upload.repository";
 import { adminCtx } from "../../../tests/helpers/contexts";
 import { PdfLibInspector } from "../../infrastructure/pdf/pdf-lib-inspector";
 import {
@@ -22,6 +23,7 @@ function setup() {
   const deps = {
     pages,
     storage,
+    uploads: new InMemoryPageUploadRepository(),
     detector: new FakeFileTypeDetector(),
     ids,
     logger,
```

**`apps/backend/src/application/cms/page-use-cases.ts`**

```diff
@@ -3,15 +3,19 @@ import {
   assertKnownPageSection,
   assertValidPageContent,
   collectFileMarkers,
+  collectUploadIds,
   isCatalogueFile,
   maxBytesFor,
   normalizeStorageUrls,
   type Page,
   pageObjectKey,
+  pageObjectPrefix,
   replaceFileMarkers,
+  replaceUploadMarkers,
   resolveStorageMarkers,
 } from "../../domain/cms/page";
 import type { PageFilter, PageRepository } from "../../domain/cms/page.repository";
+import type { PageUploadRepository } from "../../domain/cms/page-upload.repository";
 import {
   BusinessRuleError,
   ConflictError,
@@ -61,6 +65,7 @@ interface PageDeps {
 }
 
 interface WriteDeps extends PageDeps {
+  uploads: PageUploadRepository;
   detector: FileTypeDetector;
   ids: IdGenerator;
   logger: AppLogger;
@@ -113,8 +118,10 @@ async function prepareData(
   raw: string,
   files: PageUpload[],
   stored: unknown,
-): Promise<{ data: unknown; uploadedKeys: string[] }> {
-  const parsed = normalizeStorageUrls(parseJson(raw), publicPrefix(deps.storage));
+): Promise<{ data: unknown; uploadedKeys: string[]; uploadIds: string[] }> {
+  const received = normalizeStorageUrls(parseJson(raw), publicPrefix(deps.storage));
+  const uploadIds = collectUploadIds(received);
+  const parsed = await resolveUploadMarkers(deps, page, section, received, uploadIds);
   const markers = collectFileMarkers(parsed);
   const byField = new Map(files.map((file) => [file.field, file]));
   if (byField.size !== files.length) throw new BusinessRuleError("duplicate file field");
@@ -157,13 +164,49 @@ async function prepareData(
     if (isCatalogueFile(page, section)) {
       data = await applyCatalogueFileMeta(deps, { data, uploads, stored });
     }
-    return { data, uploadedKeys };
+    return { data, uploadedKeys, uploadIds };
   } catch (error) {
     await discardUploads(deps, uploadedKeys);
     throw error;
   }
 }
 
+/** `@upload:<id>` → objek yang sudah selesai diunggah bertahap untuk section yang sama. */
+async function resolveUploadMarkers(
+  deps: WriteDeps,
+  page: string,
+  section: string,
+  data: unknown,
+  uploadIds: string[],
+): Promise<unknown> {
+  const keys = new Map<string, string>();
+  for (const id of uploadIds) {
+    const upload = await deps.uploads.findById(id);
+    if (
+      upload?.status !== "ready" ||
+      !upload.objectKey.startsWith(pageObjectPrefix(page, section))
+    ) {
+      throw new BusinessRuleError("upload not found");
+    }
+    keys.set(id, upload.objectKey);
+  }
+  return replaceUploadMarkers(data, keys);
+}
+
+/**
+ * File sudah menjadi milik section: barisnya ditutup supaya tidak bisa dibatalkan lagi. Best effort:
+ * section sudah tersimpan, jadi kegagalan di sini tidak boleh memicu pembuangan file.
+ */
+async function closeUploads(deps: WriteDeps, ids: string[], ctx: ActionContext): Promise<void> {
+  for (const id of ids) {
+    try {
+      await deps.uploads.softDelete(id, ctx.actor);
+    } catch (error) {
+      deps.logger.warn({ type: "cms", uploadId: id, error }, "failed to close page upload");
+    }
+  }
+}
+
 /** Best effort: upload dari request yang gagal disimpan tidak boleh menjadi file yatim. */
 async function discardUploads(deps: WriteDeps, keys: string[]): Promise<void> {
   for (const key of keys) {
@@ -187,7 +230,7 @@ export class CreatePageUseCase implements UseCase<CreatePageInput, PageDto> {
     if (await this.deps.pages.findByPageSection(page, section)) {
       throw new ConflictError("page section already exists");
     }
-    const { data, uploadedKeys } = await prepareData(
+    const { data, uploadedKeys, uploadIds } = await prepareData(
       this.deps,
       page,
       section,
@@ -200,6 +243,7 @@ export class CreatePageUseCase implements UseCase<CreatePageInput, PageDto> {
         { id: this.deps.ids.next(), page, section, status: input.status, data },
         ctx.actor,
       );
+      await closeUploads(this.deps, uploadIds, ctx);
       return toPageDto(created, this.deps.storage);
     } catch (error) {
       await discardUploads(this.deps, uploadedKeys);
@@ -231,6 +275,7 @@ export class UpdatePageUseCase implements UseCase<UpdatePageInput, PageDto> {
 
     let data: unknown;
     let uploadedKeys: string[] = [];
+    let uploadIds: string[] = [];
     if (input.data !== undefined) {
       // `data` menggantikan seluruh isi lama (bukan merge). Objek lama yang tidak dirujuk lagi
       // sengaja tidak dihapus dari storage.
@@ -244,6 +289,7 @@ export class UpdatePageUseCase implements UseCase<UpdatePageInput, PageDto> {
       );
       data = prepared.data;
       uploadedKeys = prepared.uploadedKeys;
+      uploadIds = prepared.uploadIds;
     }
     try {
       const updated = await this.deps.pages.update(
@@ -251,6 +297,7 @@ export class UpdatePageUseCase implements UseCase<UpdatePageInput, PageDto> {
         { status: input.status, data },
         ctx.actor,
       );
+      await closeUploads(this.deps, uploadIds, ctx);
       return toPageDto(updated, this.deps.storage);
     } catch (error) {
       await discardUploads(this.deps, uploadedKeys);
```

5. Container dan endpoint. Rute `/uploads` didaftarkan **sebelum** `/:id`:

**`apps/backend/src/container.ts`**

```diff
@@ -104,6 +104,12 @@ import { UpdateProductUseCase } from "./application/catalog/update-product.use-c
 import { UpdateProductImageUseCase } from "./application/catalog/update-product-image.use-case";
 import { UpdateVariantUseCase } from "./application/catalog/update-variant.use-case";
 import { UploadProductImagesUseCase } from "./application/catalog/upload-product-images.use-case";
+import {
+  AbortPageUploadUseCase,
+  CompletePageUploadUseCase,
+  InitPageUploadUseCase,
+  PutPageUploadPartUseCase,
+} from "./application/cms/page-upload-use-cases";
 import {
   CreatePageUseCase,
   GetPageUseCase,
@@ -447,6 +453,10 @@ export interface Container {
     cms: {
       createPage: CreatePageUseCase;
       updatePage: UpdatePageUseCase;
+      initUpload: InitPageUploadUseCase;
+      putUploadPart: PutPageUploadPartUseCase;
+      completeUpload: CompletePageUploadUseCase;
+      abortUpload: AbortPageUploadUseCase;
       listPages: ListPagesUseCase;
       getPage: GetPageUseCase;
       listPublicPages: ListPublicPagesUseCase;
@@ -562,8 +572,16 @@ export async function createContainer(
   const detector = new MagicBytesFileTypeDetector();
   const clock = new SystemClock();
   const privateDeps = { storage, detector, ids, logger };
+  const pageUploadDeps = {
+    uploads: repos.pageUploads,
+    storage,
+    detector,
+    ids,
+    limits: config.storage,
+  };
   const pageWriteDeps = {
     pages: repos.pages,
+    uploads: repos.pageUploads,
     storage,
     detector,
     ids,
@@ -882,6 +900,10 @@ export async function createContainer(
     cms: {
       createPage: new CreatePageUseCase(pageWriteDeps),
       updatePage: new UpdatePageUseCase(pageWriteDeps),
+      initUpload: new InitPageUploadUseCase(pageUploadDeps),
+      putUploadPart: new PutPageUploadPartUseCase(pageUploadDeps),
+      completeUpload: new CompletePageUploadUseCase(pageUploadDeps),
+      abortUpload: new AbortPageUploadUseCase(pageUploadDeps),
       listPages: new ListPagesUseCase({ pages: repos.pages, storage }),
       getPage: new GetPageUseCase({ pages: repos.pages, storage }),
       listPublicPages: new ListPublicPagesUseCase({ pages: repos.pages, storage }),
```

**`apps/backend/src/presentation/http/modules/cms/admin-page.controller.ts`**

```diff
@@ -131,6 +131,94 @@ export const adminPageController = (c: Container) => {
         response: { 201: dataEnvelope(pageSchema), ...uploadErrors },
       },
     )
+    .post(
+      "/uploads",
+      async ({ body, request, status }) => {
+        const data = await runAction(c.logger, uc.initUpload, body, contextOf(request), {
+          entityId: (x) => x.uploadId,
+        });
+        return status(201, { data });
+      },
+      {
+        requirePermission: "page.update",
+        parse: "json",
+        body: t.Object({
+          page: t.String({ minLength: 1, maxLength: 50 }),
+          section: t.String({ minLength: 1, maxLength: 50 }),
+          mimeType: t.String({ minLength: 1, maxLength: 100 }),
+          sizeBytes: t.Integer({ minimum: 1 }),
+        }),
+        response: {
+          201: dataEnvelope(t.Object({ uploadId: t.String(), partSize: t.Number() })),
+          ...uploadErrors,
+        },
+      },
+    )
+    .post(
+      "/uploads/:id/parts",
+      async ({ params, body, request }) => ({
+        data: await runAction(
+          c.logger,
+          uc.putUploadPart,
+          {
+            id: params.id,
+            partNumber: body.partNumber,
+            bytes: new Uint8Array(await body.chunk.arrayBuffer()),
+          },
+          contextOf(request),
+          { entityId: () => params.id },
+        ),
+      }),
+      {
+        requirePermission: "page.update",
+        params: idParams,
+        body: t.Object({
+          partNumber: t.Numeric({ minimum: 1, maximum: 10000 }),
+          chunk: t.File(),
+        }),
+        response: {
+          200: dataEnvelope(t.Object({ partNumber: t.Number(), etag: t.String() })),
+          ...uploadErrors,
+        },
+      },
+    )
+    .post(
+      "/uploads/:id/complete",
+      async ({ params, body, request }) => ({
+        data: await runAction(
+          c.logger,
+          uc.completeUpload,
+          { id: params.id, parts: body.parts },
+          contextOf(request),
+          { entityId: (x) => x.id },
+        ),
+      }),
+      {
+        requirePermission: "page.update",
+        parse: "json",
+        params: idParams,
+        body: t.Object({
+          parts: t.Array(t.Object({ partNumber: t.Integer({ minimum: 1 }), etag: t.String() }), {
+            minItems: 1,
+            maxItems: 10000,
+          }),
+        }),
+        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...uploadErrors },
+      },
+    )
+    .delete(
+      "/uploads/:id",
+      async ({ params, request }) => ({
+        data: await runAction(c.logger, uc.abortUpload, { id: params.id }, contextOf(request), {
+          entityId: (x) => x.id,
+        }),
+      }),
+      {
+        requirePermission: "page.update",
+        params: idParams,
+        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
+      },
+    )
     .patch(
       "/:id",
       async ({ params, body, request }) => ({
```

**`apps/backend/tests/helpers/test-container.ts`**

```diff
@@ -104,6 +104,12 @@ import { UpdateProductUseCase } from "../../src/application/catalog/update-produ
 import { UpdateProductImageUseCase } from "../../src/application/catalog/update-product-image.use-case";
 import { UpdateVariantUseCase } from "../../src/application/catalog/update-variant.use-case";
 import { UploadProductImagesUseCase } from "../../src/application/catalog/upload-product-images.use-case";
+import {
+  AbortPageUploadUseCase,
+  CompletePageUploadUseCase,
+  InitPageUploadUseCase,
+  PutPageUploadPartUseCase,
+} from "../../src/application/cms/page-upload-use-cases";
 import {
   CreatePageUseCase,
   GetPageUseCase,
@@ -339,8 +345,16 @@ export function createTestContainer(overrides: TestContainerOverrides = {}) {
   const storage = new InMemoryFileStorage();
   const detector = new FakeFileTypeDetector();
   const clock = new FakeClock(new Date("2026-12-09T10:00:00.000Z"));
+  const pageUploadDeps = {
+    uploads: access.pageUploads,
+    storage,
+    detector,
+    ids,
+    limits: TEST_CONFIG.storage,
+  };
   const pageWriteDeps = {
     pages: access.pages,
+    uploads: access.pageUploads,
     storage,
     detector,
     ids,
@@ -668,6 +682,10 @@ export function createTestContainer(overrides: TestContainerOverrides = {}) {
       cms: {
         createPage: new CreatePageUseCase(pageWriteDeps),
         updatePage: new UpdatePageUseCase(pageWriteDeps),
+        initUpload: new InitPageUploadUseCase(pageUploadDeps),
+        putUploadPart: new PutPageUploadPartUseCase(pageUploadDeps),
+        completeUpload: new CompletePageUploadUseCase(pageUploadDeps),
+        abortUpload: new AbortPageUploadUseCase(pageUploadDeps),
         listPages: new ListPagesUseCase({ pages: access.pages, storage }),
         getPage: new GetPageUseCase({ pages: access.pages, storage }),
         listPublicPages: new ListPublicPagesUseCase({ pages: access.pages, storage }),
```

**Selesai jika:** `bun run verify` dan `bun run --cwd apps/backend test:integration` hijau.
Commit: `feat(backend): upload bertahap gambar pages`.

---

## 4. Tahap 4 — Webadmin

1. Pemeriksaan tipe dan pengiriman per part, dipakai bersama Media Library dan Pages. Tipe yang dikirim saat `init` adalah hasil
   magic byte, bukan `File.type`: PNG bernama `.jpg` tetap diterima sebagai PNG:

**`apps/webadmin/src/application/media/detect-source-type.ts`** (file baru)

```ts
import { detectFileSignature, FILE_SIGNATURE_BYTES } from "@khena/shared";
import type { UploadSource } from "../ports/media-repository.port";
import { AppError } from "../shared/app-error";

export const MEDIA_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "application/pdf",
  "video/mp4",
] as const;

/**
 * Tipe dari magic byte (K73), bukan dari ekstensi yang dipakai browser untuk `File.type`. Melempar error
 * yang sama dengan backend supaya pesannya sama.
 */
export async function detectSourceType(
  source: UploadSource,
  allowed: readonly string[],
): Promise<string> {
  const head = await source.slice(0, Math.min(FILE_SIGNATURE_BYTES, source.size));
  const mime = detectFileSignature(head);
  if (!mime || !allowed.includes(mime)) {
    throw new AppError(415, "UNSUPPORTED_MEDIA_TYPE", "unsupported file type");
  }
  return mime;
}
```

**`apps/webadmin/src/application/media/send-parts.ts`** (file baru)

```ts
import type { MultipartPartDto } from "@khena/shared";
import type { UploadSource } from "../ports/media-repository.port";

/** Mengirim file per `partSize`, berurutan. `onProgress` menerima 0–100. */
export async function sendParts(
  source: UploadSource,
  partSize: number,
  send: (partNumber: number, bytes: Uint8Array<ArrayBuffer>) => Promise<MultipartPartDto>,
  onProgress?: (percent: number) => void,
): Promise<MultipartPartDto[]> {
  const parts: MultipartPartDto[] = [];
  const total = Math.ceil(source.size / partSize);
  for (let index = 0; index < total; index++) {
    const start = index * partSize;
    const bytes = await source.slice(start, Math.min(start + partSize, source.size));
    parts.push(await send(index + 1, bytes));
    onProgress?.(Math.round(((index + 1) / total) * 100));
  }
  return parts;
}
```

**`apps/webadmin/src/application/media/upload-media-file.ts`**

```diff
@@ -1,5 +1,7 @@
-import type { MediaFileDto, MultipartPartDto } from "@khena/shared";
+import type { MediaFileDto } from "@khena/shared";
 import type { MediaRepository, UploadSource } from "../ports/media-repository.port";
+import { detectSourceType, MEDIA_MIME_TYPES } from "./detect-source-type";
+import { sendParts } from "./send-parts";
 
 /** Batas upload langsung di backend (MEDIA_MAX_DIRECT_UPLOAD_BYTES default). Di atas ini pakai multipart. */
 export const DIRECT_UPLOAD_MAX_BYTES = 10 * 1024 * 1024;
@@ -11,10 +13,16 @@ export const DIRECT_UPLOAD_MAX_BYTES = 10 * 1024 * 1024;
  */
 export async function uploadMediaFile(
   repo: MediaRepository,
-  source: UploadSource,
+  picked: UploadSource,
   path: string,
   onProgress?: (percent: number) => void,
 ): Promise<MediaFileDto> {
+  const source: UploadSource = {
+    name: picked.name,
+    size: picked.size,
+    type: await detectSourceType(picked, MEDIA_MIME_TYPES),
+    slice: (start, end) => picked.slice(start, end),
+  };
   if (source.size <= DIRECT_UPLOAD_MAX_BYTES) {
     const file = await repo.uploadDirect(source, path);
     onProgress?.(100);
@@ -22,15 +30,13 @@ export async function uploadMediaFile(
   }
 
   const init = await repo.multipartInit(source, path);
-  const parts: MultipartPartDto[] = [];
   try {
-    const totalParts = Math.ceil(source.size / init.partSize);
-    for (let index = 0; index < totalParts; index++) {
-      const start = index * init.partSize;
-      const bytes = await source.slice(start, Math.min(start + init.partSize, source.size));
-      parts.push(await repo.multipartPart(init.mediaId, index + 1, bytes));
-      onProgress?.(Math.round(((index + 1) / totalParts) * 100));
-    }
+    const parts = await sendParts(
+      source,
+      init.partSize,
+      (partNumber, bytes) => repo.multipartPart(init.mediaId, partNumber, bytes),
+      onProgress,
+    );
     return await repo.multipartComplete(init.mediaId, parts);
   } catch (error) {
     // Pembatalan best-effort: error asli yang dilempar ke pemanggil.
```

2. Save section Pages. Total gambar di satu request dibatasi 10 MB, supaya beberapa slide sekaligus tidak memenuhi memori server:

**`apps/webadmin/src/application/cms/page.use-cases.ts`**

```diff
@@ -1,4 +1,7 @@
 import type { PageDto, PageStatus } from "@khena/shared";
+import { detectSourceType } from "../media/detect-source-type";
+import { sendParts } from "../media/send-parts";
+import type { UploadSource } from "../ports/media-repository.port";
 import type { PageFilePart, PageRepository } from "../ports/page-repository.port";
 import { AppError } from "../shared/app-error";
 
@@ -32,11 +35,85 @@ export interface UpsertSectionInput {
   files: PageFilePart[];
 }
 
+/** Batas gambar yang ikut di request Save (backend: 5 MB per gambar). */
+const INLINE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
+/** Batas TOTAL gambar di satu request, supaya banyak slide sekaligus tidak memenuhi memori server. */
+const INLINE_TOTAL_MAX_BYTES = 10 * 1024 * 1024;
+const PAGE_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
+
+interface UploadedFiles {
+  data: unknown;
+  files: PageFilePart[];
+  uploadIds: string[];
+}
+
+/**
+ * Gambar besar diunggah bertahap lebih dulu (K71) dan penandanya diganti dari `@file:<key>` menjadi
+ * `@upload:<id>`. Katalog selalu satu request karena backend membaca PDF-nya (K70).
+ */
+async function uploadLargeFiles(
+  repo: PageRepository,
+  toSource: (file: File) => UploadSource,
+  input: UpsertSectionInput,
+): Promise<UploadedFiles> {
+  if (input.page === "catalogue") return { data: input.data, files: input.files, uploadIds: [] };
+  const files: PageFilePart[] = [];
+  const uploadIds: string[] = [];
+  let json = JSON.stringify(input.data);
+  let inlineBytes = 0;
+  try {
+    for (const part of input.files) {
+      const { size } = part.file;
+      if (size <= INLINE_IMAGE_MAX_BYTES && inlineBytes + size <= INLINE_TOTAL_MAX_BYTES) {
+        inlineBytes += size;
+        files.push(part);
+        continue;
+      }
+      const source = toSource(part.file);
+      const { uploadId, partSize } = await repo.initUpload({
+        page: input.page,
+        section: input.section,
+        mimeType: await detectSourceType(source, PAGE_IMAGE_MIME_TYPES),
+        sizeBytes: size,
+      });
+      uploadIds.push(uploadId);
+      const parts = await sendParts(source, partSize, (partNumber, bytes) =>
+        repo.uploadPart(uploadId, partNumber, bytes),
+      );
+      await repo.completeUpload(uploadId, parts);
+      json = json.replaceAll(`"@file:${part.key}"`, `"@upload:${uploadId}"`);
+    }
+  } catch (error) {
+    await abortUploads(repo, uploadIds);
+    throw error;
+  }
+  return { data: JSON.parse(json), files, uploadIds };
+}
+
+/** Best effort: error asli yang dilempar ke pemanggil. */
+async function abortUploads(repo: PageRepository, ids: string[]): Promise<void> {
+  for (const id of ids) await repo.abortUpload(id).catch(() => undefined);
+}
+
+export async function saveSection(
+  repo: PageRepository,
+  toSource: (file: File) => UploadSource,
+  input: UpsertSectionInput,
+): Promise<PageDto> {
+  const { data, files, uploadIds } = await uploadLargeFiles(repo, toSource, input);
+  try {
+    return await upsertPageSection(repo, { ...input, data, files });
+  } catch (error) {
+    await abortUploads(repo, uploadIds);
+    throw error;
+  }
+}
+
 /**
  * Upsert satu section. Baris lahir saat Save pertama (POST); selanjutnya PATCH. Bila POST
  * ditolak 409 (baris dibuat admin lain / cache basi), baris dicari ulang lalu di-PATCH.
  */
-export async function upsertPageSection(
+async function upsertPageSection(
   repo: PageRepository,
   input: UpsertSectionInput,
 ): Promise<PageDto> {
```

**`apps/webadmin/src/application/ports/page-repository.port.ts`**

```diff
@@ -1,4 +1,4 @@
-import type { PageDto, PageStatus } from "@khena/shared";
+import type { MultipartPartDto, PageDto, PageStatus } from "@khena/shared";
 
 /** File upload untuk satu section; `key` dirujuk dari `data` lewat penanda `@file:<key>`. */
 export interface PageFilePart {
@@ -21,4 +21,19 @@ export interface PageRepository {
   create(input: SavePageInput & { page: string; section: string }): Promise<PageDto>;
   /** `data` MENGGANTIKAN seluruh isi lama (bukan merge). */
   update(id: string, input: SavePageInput): Promise<PageDto>;
+  /** Upload bertahap untuk gambar besar; hasilnya dirujuk dari `data` lewat `@upload:<uploadId>`. */
+  initUpload(input: {
+    page: string;
+    section: string;
+    mimeType: string;
+    sizeBytes: number;
+  }): Promise<{ uploadId: string; partSize: number }>;
+  uploadPart(
+    uploadId: string,
+    partNumber: number,
+    bytes: Uint8Array<ArrayBuffer>,
+  ): Promise<MultipartPartDto>;
+  completeUpload(uploadId: string, parts: MultipartPartDto[]): Promise<void>;
+  /** Membatalkan upload, atau membuang file yang sudah selesai tetapi tidak jadi dipakai. */
+  abortUpload(uploadId: string): Promise<void>;
 }
```

**`apps/webadmin/src/presentation/pages/pages/usePagesApi.ts`**

```diff
@@ -2,9 +2,9 @@ import type { PageDto, PageStatus } from "@khena/shared";
 import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
 import {
   listPages,
+  saveSection,
   setPageStatus,
   type UpsertSectionInput,
-  upsertPageSection,
 } from "../../../application/cms/page.use-cases";
 import { container } from "../../../container";
 
@@ -35,7 +35,8 @@ export function usePagesApi(options?: { enabled?: boolean }) {
   const invalidate = () => queryClient.invalidateQueries({ queryKey: ["pages"] });
 
   const saveMutation = useMutation({
-    mutationFn: (args: UpsertSectionArgs) => upsertPageSection(container.pages, args),
+    mutationFn: (args: UpsertSectionArgs) =>
+      saveSection(container.pages, container.toUploadSource, args),
     meta: { action: "page.page.save" },
     onSuccess: invalidate,
   });
```

3. HTTP. Batas waktu umum 20 detik terlalu pendek untuk part 10 MB:

**`apps/webadmin/src/infrastructure/http/api-client.ts`**

```diff
@@ -17,6 +17,9 @@ export function setUnauthorizedHandler(handler: () => void): void {
   onUnauthorized = handler;
 }
 
+/** Upload file atau satu part 10 MB: 20 detik terlalu pendek untuk koneksi lambat. */
+export const UPLOAD_TIMEOUT_MS = 300_000;
+
 export const apiClient = axios.create({
   baseURL: `${env.apiBaseUrl}/api`,
   withCredentials: true,
```

**`apps/webadmin/src/infrastructure/repositories/http-media.repository.ts`**

```diff
@@ -13,7 +13,7 @@ import type {
   UploadSource,
 } from "../../application/ports/media-repository.port";
 import { env } from "../config/env";
-import { getData, getEnvelope, sendData } from "../http/api-client";
+import { getData, getEnvelope, sendData, UPLOAD_TIMEOUT_MS } from "../http/api-client";
 
 /** Path folder dipakai sebagai segmen URL: tiap segmen di-encode sendiri supaya "/" tetap pemisah. */
 function toPathSegments(path: string): string {
@@ -66,7 +66,9 @@ export class HttpMediaRepository implements MediaRepository {
       source.name,
     );
     form.append("path", path);
-    return sendData<MediaFileDto>("post", "/admin/media/upload-direct", form);
+    return sendData<MediaFileDto>("post", "/admin/media/upload-direct", form, {
+      timeout: UPLOAD_TIMEOUT_MS,
+    });
   }
 
   multipartInit(source: UploadSource, path: string) {
@@ -83,14 +85,20 @@ export class HttpMediaRepository implements MediaRepository {
     form.append("mediaId", mediaId);
     form.append("partNumber", String(partNumber));
     form.append("chunk", new Blob([bytes]), "chunk");
-    return sendData<MultipartPartDto>("post", "/admin/media/upload-multipart/part", form);
+    return sendData<MultipartPartDto>("post", "/admin/media/upload-multipart/part", form, {
+      timeout: UPLOAD_TIMEOUT_MS,
+    });
   }
 
   multipartComplete(mediaId: string, parts: MultipartPartDto[]) {
-    return sendData<MediaFileDto>("post", "/admin/media/upload-multipart/complete", {
-      mediaId,
-      parts,
-    });
+    return sendData<MediaFileDto>(
+      "post",
+      "/admin/media/upload-multipart/complete",
+      { mediaId, parts },
+      {
+        timeout: UPLOAD_TIMEOUT_MS,
+      },
+    );
   }
 
   async multipartAbort(mediaId: string) {
```

**`apps/webadmin/src/infrastructure/repositories/http-page.repository.ts`**

```diff
@@ -1,6 +1,6 @@
-import type { PageDto } from "@khena/shared";
+import type { MultipartPartDto, PageDto } from "@khena/shared";
 import type { PageRepository, SavePageInput } from "../../application/ports/page-repository.port";
-import { getData, sendData } from "../http/api-client";
+import { getData, sendData, UPLOAD_TIMEOUT_MS } from "../http/api-client";
 
 /** Multipart: `data` = string JSON; tiap file memakai nama field yang dirujuk `@file:<nama>`. */
 function buildFormData(input: SavePageInput): FormData {
@@ -13,9 +13,8 @@ function buildFormData(input: SavePageInput): FormData {
   return form;
 }
 
-/** Upload PDF katalog bisa 50 MB: batas 20 detik bawaan client terlalu pendek. */
 function uploadConfig(input: SavePageInput) {
-  return input.files?.length ? { timeout: 300_000 } : undefined;
+  return input.files?.length ? { timeout: UPLOAD_TIMEOUT_MS } : undefined;
 }
 
 export class HttpPageRepository implements PageRepository {
@@ -29,4 +28,22 @@ export class HttpPageRepository implements PageRepository {
     const url = `/admin/pages/${id}`;
     return sendData<PageDto>("patch", url, buildFormData(input), uploadConfig(input));
   }
+
+  initUpload(input: { page: string; section: string; mimeType: string; sizeBytes: number }) {
+    return sendData<{ uploadId: string; partSize: number }>("post", "/admin/pages/uploads", input);
+  }
+  uploadPart(uploadId: string, partNumber: number, bytes: Uint8Array<ArrayBuffer>) {
+    const form = new FormData();
+    form.append("partNumber", String(partNumber));
+    form.append("chunk", new Blob([bytes]), "chunk");
+    const url = `/admin/pages/uploads/${uploadId}/parts`;
+    return sendData<MultipartPartDto>("post", url, form, { timeout: UPLOAD_TIMEOUT_MS });
+  }
+  async completeUpload(uploadId: string, parts: MultipartPartDto[]) {
+    const url = `/admin/pages/uploads/${uploadId}/complete`;
+    await sendData<{ id: string }>("post", url, { parts }, { timeout: UPLOAD_TIMEOUT_MS });
+  }
+  async abortUpload(uploadId: string) {
+    await sendData<{ id: string }>("delete", `/admin/pages/uploads/${uploadId}`);
+  }
 }
```

4. Tampilan. Tidak ada komponen baru; yang berubah hanya batas, pesan, dan pemeriksaan saat file dipilih:

**`apps/webadmin/src/presentation/lib/error-message.ts`**

```diff
@@ -110,9 +110,9 @@ export function errorMessage(error: unknown): string {
     case "BAD_REQUEST":
       return translateBadRequest(error.message);
     case "PAYLOAD_TOO_LARGE":
-      return "Maximum file size is 5 MB.";
+      return "The file is too large.";
     case "UNSUPPORTED_MEDIA_TYPE":
-      return "File must be JPG, PNG, or WebP.";
+      return "This file type is not supported.";
     case "CAPTCHA_FAILED":
       return "We couldn't verify that you're human. Please try again.";
     case "CAPTCHA_UNAVAILABLE":
```

**`apps/webadmin/src/presentation/lib/file-type.ts`** (file baru)

```ts
import { detectFileSignature, FILE_SIGNATURE_BYTES } from "@khena/shared";

/** Memeriksa magic byte file yang dipilih (K73). Backend tetap memeriksa ulang. */
export async function hasFileType(file: File, allowed: readonly string[]): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, FILE_SIGNATURE_BYTES).arrayBuffer());
  const mime = detectFileSignature(head);
  return mime !== null && allowed.includes(mime);
}
```

**`apps/webadmin/src/presentation/pages/pages/CatalogueEditor.tsx`**

```diff
@@ -15,15 +15,18 @@ import { IconExternalLink, IconFileTypePdf, IconUpload } from "@tabler/icons-rea
 import { useState } from "react";
 import { useForm } from "react-hook-form";
 import { errorMessage } from "@/presentation/lib/error-message";
+import { hasFileType } from "@/presentation/lib/file-type";
 import { isAppError } from "../../../application/shared/app-error";
 import { type CatalogueFormData, catalogueSchema } from "./catalogueSchema";
 import { formatFileSize, formatUpdatedAt } from "./format";
 import { CATALOGUE_MAX_PDF_BYTES, CATALOGUE_TOO_LARGE_MESSAGE } from "./pagesUpload";
 
-/** Pesan umum upload CMS berbicara soal gambar 5 MB, jadi dua kasus ini diterjemahkan sendiri. */
+const NOT_PDF_MESSAGE = "File must be a PDF.";
+
+/** Pesan umum upload tidak menyebut PDF atau 50 MB, jadi dua kasus ini diterjemahkan sendiri. */
 export function catalogueErrorMessage(error: unknown): string {
   if (isAppError(error)) {
-    if (error.code === "UNSUPPORTED_MEDIA_TYPE") return "File must be a PDF.";
+    if (error.code === "UNSUPPORTED_MEDIA_TYPE") return NOT_PDF_MESSAGE;
     if (error.code === "PAYLOAD_TOO_LARGE") return CATALOGUE_TOO_LARGE_MESSAGE;
   }
   return errorMessage(error);
@@ -51,6 +54,7 @@ export function CatalogueEditor({
   canSave = true,
 }: CatalogueEditorProps) {
   const [file, setFile] = useState<File | null>(null);
+  const [notPdf, setNotPdf] = useState(false);
   const {
     register,
     handleSubmit,
@@ -60,8 +64,13 @@ export function CatalogueEditor({
     defaultValues: { edition: catalogue?.edition ?? "" },
   });
 
-  const fileError =
-    file && file.size > CATALOGUE_MAX_PDF_BYTES ? CATALOGUE_TOO_LARGE_MESSAGE : undefined;
+  const tooLarge = file && file.size > CATALOGUE_MAX_PDF_BYTES;
+  const fileError = notPdf ? NOT_PDF_MESSAGE : tooLarge ? CATALOGUE_TOO_LARGE_MESSAGE : undefined;
+
+  const handlePick = async (picked: File | null) => {
+    setFile(picked);
+    setNotPdf(picked !== null && !(await hasFileType(picked, ["application/pdf"])));
+  };
 
   const onSubmit = (data: CatalogueFormData) => {
     if (fileError) return;
@@ -139,7 +148,7 @@ export function CatalogueEditor({
             leftSection={<IconUpload size={16} />}
             clearable
             value={file}
-            onChange={setFile}
+            onChange={handlePick}
             error={fileError}
           />
         </Stack>
```

**`apps/webadmin/src/presentation/pages/pages/CraftmanshipSectionEditor.tsx`**

```diff
@@ -16,6 +16,7 @@ import { modals } from "@mantine/modals";
 import { IconArrowDown, IconArrowUp, IconPlus, IconTrash } from "@tabler/icons-react";
 import { useEffect, useRef, useState } from "react";
 import { Controller, useForm } from "react-hook-form";
+import { hasFileType } from "@/presentation/lib/file-type";
 import { pluralize } from "@/presentation/lib/format";
 import { notify } from "@/presentation/lib/notify";
 import {
@@ -27,7 +28,12 @@ import {
   MIN_SLIDE_SECONDS,
 } from "./craftmanshipSectionSchema";
 import type { CraftmanshipSection } from "./landingTypes";
-import { PAGES_ACCEPTED_IMAGE_TYPES, PAGES_MAX_IMAGE_BYTES } from "./pagesUpload";
+import {
+  PAGES_ACCEPTED_IMAGE_TYPES,
+  PAGES_IMAGE_MIME_TYPES,
+  PAGES_IMAGE_TYPE_MESSAGE,
+  PAGES_MAX_IMAGE_BYTES,
+} from "./pagesUpload";
 
 /** Buang "/" di depan supaya tidak dobel dengan leftSection input. */
 function stripLeadingSlash(value: string) {
@@ -144,17 +150,22 @@ export function CraftmanshipSectionEditor({
     });
   };
 
-  const handleFilesSelected = (list: FileList | null) => {
+  const handleFilesSelected = async (list: FileList | null) => {
     // Baca dulu SEBELUM reset — `list` adalah FileList live milik input;
     // mereset `.value` lebih dulu mengosongkannya sebelum sempat dibaca.
     const files = Array.from(list ?? []);
     if (fileInputRef.current) fileInputRef.current.value = "";
     if (files.length === 0) return;
 
-    const validFiles = files.filter((f) => f.size <= PAGES_MAX_IMAGE_BYTES);
-    if (validFiles.length < files.length) {
-      notify.error("Some images exceed 5 MB and were skipped");
+    const smallEnough = files.filter((f) => f.size <= PAGES_MAX_IMAGE_BYTES);
+    if (smallEnough.length < files.length) {
+      notify.error("Some images exceed 500 MB and were skipped");
     }
+    const isImage = await Promise.all(
+      smallEnough.map((file) => hasFileType(file, PAGES_IMAGE_MIME_TYPES)),
+    );
+    const validFiles = smallEnough.filter((_, index) => isImage[index]);
+    if (validFiles.length < smallEnough.length) notify.error(PAGES_IMAGE_TYPE_MESSAGE);
     if (validFiles.length === 0) return;
 
     const newSlides = validFiles.map((file) => ({
```

**`apps/webadmin/src/presentation/pages/pages/ImageUploadCard.tsx`**

```diff
@@ -11,9 +11,15 @@ import {
 } from "@mantine/core";
 import { IconTrash } from "@tabler/icons-react";
 import { useEffect, useRef } from "react";
+import { hasFileType } from "@/presentation/lib/file-type";
 import { notify } from "@/presentation/lib/notify";
 import type { ImageValue } from "./pagesMapper";
-import { PAGES_ACCEPTED_IMAGE_TYPES, PAGES_MAX_IMAGE_BYTES } from "./pagesUpload";
+import {
+  PAGES_ACCEPTED_IMAGE_TYPES,
+  PAGES_IMAGE_MIME_TYPES,
+  PAGES_IMAGE_TYPE_MESSAGE,
+  PAGES_MAX_IMAGE_BYTES,
+} from "./pagesUpload";
 
 interface ImageUploadCardProps {
   title: string; // judul card, mis. "Hero Image"
@@ -58,13 +64,17 @@ export function ImageUploadCard({
     };
   }, []);
 
-  const handleFileSelected = (list: FileList | null) => {
+  const handleFileSelected = async (list: FileList | null) => {
     const file = list?.[0];
     // Reset value supaya file yang sama bisa dipilih lagi setelah ini.
     if (fileInputRef.current) fileInputRef.current.value = "";
     if (!file) return;
     if (file.size > PAGES_MAX_IMAGE_BYTES) {
-      notify.error("Image exceeds 5 MB");
+      notify.error("Image exceeds 500 MB");
+      return;
+    }
+    if (!(await hasFileType(file, PAGES_IMAGE_MIME_TYPES))) {
+      notify.error(PAGES_IMAGE_TYPE_MESSAGE);
       return;
     }
     if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
```

**`apps/webadmin/src/presentation/pages/pages/pagesUpload.ts`**

```diff
@@ -1,6 +1,8 @@
-/** Batas upload gambar section CMS (sama dengan backend: jpeg/png/webp, maks 5 MB). */
-export const PAGES_MAX_IMAGE_BYTES = 5 * 1024 * 1024;
-export const PAGES_ACCEPTED_IMAGE_TYPES = "image/jpeg,image/png,image/webp";
+/** Batas upload gambar section CMS (sama dengan backend, K70). */
+export const PAGES_MAX_IMAGE_BYTES = 500 * 1024 * 1024;
+export const PAGES_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
+export const PAGES_ACCEPTED_IMAGE_TYPES = PAGES_IMAGE_MIME_TYPES.join(",");
+export const PAGES_IMAGE_TYPE_MESSAGE = "File must be JPG, PNG, or WebP.";
 /** Batas PDF katalog (sama dengan backend, K34). */
 export const CATALOGUE_MAX_PDF_BYTES = 50 * 1024 * 1024;
 export const CATALOGUE_TOO_LARGE_MESSAGE = "File must be 50 MB or smaller";
```

5. E2E:

**`apps/webadmin/e2e/media.spec.ts`**

```diff
@@ -1,3 +1,4 @@
+import { readFile } from "node:fs/promises";
 import { expect, test } from "@playwright/test";
 import { loginAsOwner } from "./helpers/auth";
 
@@ -49,5 +50,25 @@ test("upload file teks bernama .png ditolak", async ({ page }) => {
   await page.goto("/media");
 
   await page.locator('input[type="file"]').setInputFiles(FAKE_IMAGE);
-  await expect(page.getByText("File must be JPG, PNG, or WebP.")).toBeVisible();
+  await expect(page.getByText("This file type is not supported.")).toBeVisible();
+});
+
+// Lebih dari 10 MB: lewat upload bertahap ke MinIO.
+test("upload file besar bernama .html disimpan sesuai isinya, bukan namanya", async ({ page }) => {
+  await loginAsOwner(page);
+  await page.goto("/media");
+  const png = Buffer.concat([await readFile(CHAIR), Buffer.alloc(11 * 1024 * 1024)]);
+  const complete = page.waitForResponse((r) => r.url().endsWith("/upload-multipart/complete"));
+
+  await page
+    .locator('input[type="file"]')
+    .setInputFiles({ name: "besar.html", mimeType: "text/html", buffer: png });
+  await expect(page.getByText("1 file uploaded")).toBeVisible();
+
+  const { url, mimeType } = (await (await complete).json()).data;
+  expect(mimeType).toBe("image/png");
+  expect(url).toMatch(/\.png$/);
+  const stored = await page.request.get(url);
+  expect(stored.headers()["content-type"]).toBe("image/png");
+  expect((await stored.body()).equals(png)).toBe(true);
 });
```

**`apps/webadmin/e2e/pages.spec.ts`**

```diff
@@ -1,3 +1,4 @@
+import { readFile } from "node:fs/promises";
 import { expect, test } from "@playwright/test";
 import { loginAsOwner } from "./helpers/auth";
 
@@ -99,3 +100,31 @@ test("pages: alt text Main Hero tersimpan", async ({ page, request }) => {
     alt,
   });
 });
+
+// Butuh object storage (MinIO). Gambar di atas 5 MB diunggah bertahap sebelum section disimpan.
+test("pages: gambar hero 11 MB tersimpan, file palsu ditolak saat dipilih", async ({ page }) => {
+  await loginAsOwner(page);
+  await page.goto("/pages/landing/bottomHero");
+  const input = page.locator('input[type="file"]');
+
+  await input.setInputFiles({
+    name: "palsu.png",
+    mimeType: "image/png",
+    buffer: Buffer.from("MZ bukan gambar"),
+  });
+  await expect(page.getByText("File must be JPG, PNG, or WebP.")).toBeVisible();
+
+  const png = Buffer.concat([await readFile(CHAIR), Buffer.alloc(11 * 1024 * 1024)]);
+  await input.setInputFiles({ name: "besar.png", mimeType: "image/png", buffer: png });
+  await page.getByLabel("Image alt text").fill("Gambar besar");
+  const saved = page.waitForResponse(
+    (r) =>
+      /\/admin\/pages(\/[0-9a-f-]+)?$/.test(r.url()) &&
+      r.request().method() !== "GET" &&
+      r.request().method() !== "OPTIONS",
+  );
+  await page.getByRole("button", { name: "Save changes" }).click();
+  await expect(page.getByText("Section updated")).toBeVisible();
+  const { url } = (await (await saved).json()).data.data.image;
+  expect((await (await page.request.get(url)).body()).equals(png)).toBe(true);
+});
```

**Selesai jika:** `bun run verify` hijau, lalu dengan MinIO menyala:

```sh
E2E_OBJECT_STORAGE=1 bun run --cwd apps/webadmin test:e2e media.spec.ts pages.spec.ts marketplaces.spec.ts products.spec.ts stocks.spec.ts
```

Di PowerShell: `$env:E2E_OBJECT_STORAGE = "1"` dulu. Matikan `bun run dev` sebelum menjalankan e2e.
Commit: `feat(webadmin): upload gambar pages sampai 500 mb dan cek magic byte`.

---

## 5. Tahap 5 — Webclient dan dokumentasi

1. Form karier dan kontak memeriksa isi file saat dipilih. Pilihan file karier sekarang hanya PDF/DOC/DOCX: backend memang sudah
   menolak gambar untuk CV, tetapi form masih menawarkannya:

**`apps/webclient/e2e/info.spec.ts`**

```diff
@@ -77,6 +77,26 @@ test("karier: lampiran dengan tipe tak didukung ditolak di form", async ({ page
   await expect(page.getByText(/is not a supported file type/)).toBeVisible();
 });
 
+test("lampiran palsu ditolak dari isinya: exe bernama .pdf dan gambar untuk CV", async ({
+  page,
+}) => {
+  const fake = { name: "cv.pdf", mimeType: "application/pdf", buffer: Buffer.from("MZ palsu") };
+  const jpeg = {
+    name: "cv.pdf",
+    mimeType: "application/pdf",
+    buffer: Buffer.from([0xff, 0xd8, 0xff]),
+  };
+  await page.goto("/info/career");
+  for (const file of [fake, jpeg]) {
+    await page.locator('input[type="file"]').setInputFiles(file);
+    await expect(page.getByText(/is not a supported file type/)).toBeVisible();
+    await expect(page.getByText("Attach CV")).toBeVisible();
+  }
+  await page.goto("/contact");
+  await page.locator('input[type="file"]').setInputFiles(fake);
+  await expect(page.getByText("File must be a PDF, DOC, DOCX, JPG, or PNG")).toBeVisible();
+});
+
 test("kontak: pesan tanpa lampiran terkirim", async ({ page }) => {
   await page.goto("/contact");
   await page.getByLabel("Full Name").fill("Dewi Lestari");
```

**`apps/webclient/src/domain/info/attachment-rules.ts`**

```diff
@@ -1,14 +1,34 @@
+import { detectFileSignature } from "@khena/shared";
+
 /** Aturan lampiran lamaran kerja, cerminan validasi backend supaya pengguna tahu sebelum mengirim. */
 export const MAX_CAREER_ATTACHMENT_BYTES = 5 * 1024 * 1024;
 
-export const ALLOWED_CAREER_ATTACHMENT_EXTENSIONS = [
-  ".pdf",
-  ".doc",
-  ".docx",
-  ".jpg",
-  ".jpeg",
-  ".png",
-] as const;
+/** Sama dengan backend: CV hanya dokumen, tanpa gambar. */
+export const ALLOWED_CAREER_ATTACHMENT_EXTENSIONS = [".pdf", ".doc", ".docx"] as const;
 
 /** Batas lampiran form kontak di backend. */
 export const MAX_INQUIRY_ATTACHMENT_BYTES = 5 * 1024 * 1024;
+
+/**
+ * Memeriksa isi file dari magic byte (K73), bukan dari nama. DOC dan DOCX berbagi wadah dengan format lain
+ * (OLE2 dan ZIP), jadi ekstensinya ikut diperiksa; isi pastinya diperiksa backend.
+ */
+export function isDocumentFile(head: Uint8Array, fileName: string): boolean {
+  const name = fileName.toLowerCase();
+  switch (detectFileSignature(head)) {
+    case "application/pdf":
+      return true;
+    case "application/x-cfb":
+      return name.endsWith(".doc");
+    case "application/zip":
+      return name.endsWith(".docx");
+    default:
+      return false;
+  }
+}
+
+/** Lampiran pesan kontak: dokumen, JPEG, atau PNG. */
+export function isInquiryFile(head: Uint8Array, fileName: string): boolean {
+  const mime = detectFileSignature(head);
+  return mime === "image/jpeg" || mime === "image/png" || isDocumentFile(head, fileName);
+}
```

**`apps/webclient/src/presentation/components/contact/contact-form.tsx`**

```diff
@@ -7,13 +7,14 @@ import { useForm } from "react-hook-form";
 import { z } from "zod";
 import { sendInquiry } from "@/application/info/info.use-cases";
 import { containerClient } from "@/container.client";
-import { MAX_INQUIRY_ATTACHMENT_BYTES } from "@/domain/info/attachment-rules";
+import { isInquiryFile, MAX_INQUIRY_ATTACHMENT_BYTES } from "@/domain/info/attachment-rules";
 import { Icon } from "@/presentation/components/icon";
 import { ICONS } from "@/presentation/components/icons";
 import { Button } from "@/presentation/components/ui/button";
 import { FormField } from "@/presentation/components/ui/form-field";
 import { useCaptcha } from "@/presentation/hooks/use-captcha";
 import { errorMessage } from "@/presentation/lib/error-message";
+import { readFileHead } from "@/presentation/lib/file-head";
 import { useToast } from "@/presentation/providers/toast-provider";
 
 const contactFormSchema = z.object({
@@ -39,13 +40,20 @@ export function ContactForm() {
   const { toast } = useToast();
   const captcha = useCaptcha("contact");
 
-  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
-    const selected = event.target.files?.[0];
+  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
+    const input = event.target;
+    const selected = input.files?.[0];
     if (!selected) return;
 
     if (selected.size > MAX_INQUIRY_ATTACHMENT_BYTES) {
       setFileError("File must be 5 MB or smaller");
-      event.target.value = "";
+      input.value = "";
+      return;
+    }
+
+    if (!isInquiryFile(await readFileHead(selected), selected.name)) {
+      setFileError("File must be a PDF, DOC, DOCX, JPG, or PNG");
+      input.value = "";
       return;
     }
 
@@ -132,7 +140,7 @@ export function ContactForm() {
             Attach File
             <input
               type="file"
-              accept="image/*,.pdf,.doc,.docx"
+              accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
               className="hidden"
               onChange={handleFileChange}
             />
```

**`apps/webclient/src/presentation/components/info/career-application-form.tsx`**

```diff
@@ -10,6 +10,7 @@ import { containerClient } from "@/container.client";
 import type { CareerSummary } from "@/domain/entities/career";
 import {
   ALLOWED_CAREER_ATTACHMENT_EXTENSIONS as ALLOWED_ATTACHMENT_EXTENSIONS,
+  isDocumentFile,
   MAX_CAREER_ATTACHMENT_BYTES as MAX_ATTACHMENT_BYTES,
 } from "@/domain/info/attachment-rules";
 import { Icon } from "@/presentation/components/icon";
@@ -18,6 +19,7 @@ import { Button } from "@/presentation/components/ui/button";
 import { FormField } from "@/presentation/components/ui/form-field";
 import { useCaptcha } from "@/presentation/hooks/use-captcha";
 import { errorMessage } from "@/presentation/lib/error-message";
+import { readFileHead } from "@/presentation/lib/file-head";
 
 const applicationSchema = z.object({
   fullName: z.string().trim().min(1, "Full name is required"),
@@ -32,11 +34,6 @@ export type CareerApplicationFormProps = {
   job: CareerSummary | null;
 };
 
-function fileExtension(fileName: string): string {
-  const dot = fileName.lastIndexOf(".");
-  return dot === -1 ? "" : fileName.slice(dot).toLowerCase();
-}
-
 function formatMaxSize(): string {
   return `${Math.round(MAX_ATTACHMENT_BYTES / (1024 * 1024))} MB`;
 }
@@ -55,8 +52,9 @@ export function CareerApplicationForm({ job }: CareerApplicationFormProps) {
   const captcha = useCaptcha("career_application");
   const [sent, setSent] = useState(false);
 
-  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
-    const file = event.target.files?.[0] ?? null;
+  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
+    const input = event.target;
+    const file = input.files?.[0] ?? null;
     setAttachmentError(null);
 
     if (!file) {
@@ -66,13 +64,13 @@ export function CareerApplicationForm({ job }: CareerApplicationFormProps) {
 
     if (file.size > MAX_ATTACHMENT_BYTES) {
       setAttachmentError(`"${file.name}" exceeds the maximum size of ${formatMaxSize()}.`);
-      event.target.value = "";
+      input.value = "";
       return;
     }
 
-    if (!(ALLOWED_ATTACHMENT_EXTENSIONS as readonly string[]).includes(fileExtension(file.name))) {
+    if (!isDocumentFile(await readFileHead(file), file.name)) {
       setAttachmentError(`"${file.name}" is not a supported file type.`);
-      event.target.value = "";
+      input.value = "";
       return;
     }
 
```

**`apps/webclient/src/presentation/lib/file-head.ts`** (file baru)

```ts
import { FILE_SIGNATURE_BYTES } from "@khena/shared";

/** Byte awal file untuk pemeriksaan magic byte, tanpa membaca seluruh file. */
export async function readFileHead(file: File): Promise<Uint8Array> {
  return new Uint8Array(await file.slice(0, FILE_SIGNATURE_BYTES).arrayBuffer());
}
```

2. **`docs/handoff-backend.md`**, bagian `/api/admin/pages`:
   - tambahkan ke tabel endpoint:

     ```md
     | POST `/uploads` | `page.update` | 201 `{ data: { uploadId, partSize } }`. Body `{ page, section, mimeType, sizeBytes }`; mulai upload bertahap (maks 500 MB, tidak untuk `catalogue/file`) |
     | POST `/uploads/:id/parts` (multipart `partNumber`, `chunk`) | `page.update` | 200 `{ data: { partNumber, etag } }`; tiap part 10 MB kecuali yang terakhir |
     | POST `/uploads/:id/complete` | `page.update` | 200 `{ data: { id } }`. Body `{ parts: [{ partNumber, etag }] }`; setelah itu dirujuk dari `data` dengan `"@upload:<uploadId>"` |
     | DELETE `/uploads/:id` | `page.update` | 200 `{ data: { id } }`; membatalkan upload, atau membuang file yang belum dipakai section |
     ```

   - di paragraf "Aturan upload", jelaskan bahwa 5 MB dan 20 MB adalah batas file yang ikut request Save, dan yang lebih besar lewat
     `/uploads` sampai 500 MB (K70, K71);
   - di daftar error, tambahkan 400 `upload not found` (saat Save), 404 `upload not found`, dan 400 `invalid part number`.
3. Di dokumen yang sama, pada endpoint impor CSV produk, stok, dan marketplace: tambahkan 413 `file too large` di atas 10 MB (K72).
4. Centang checklist §6, lalu ubah status 31 di [README](README.md) menjadi `Selesai (<hash commit terakhir>)`.

**Selesai jika:** `bun run verify` hijau dan `E2E_OBJECT_STORAGE=1 bun run --cwd apps/webclient test:e2e info.spec.ts` hijau.
Commit: `feat(webclient): cek magic byte lampiran karier dan kontak`.

---

## 6. Checklist pengujian manual

Di lokal, dengan `bun run dev`:

- [ ] Media Library: unggah video MP4 di atas 100 MB. Progres berjalan, file bisa diputar dari URL-nya.
- [x] Media Library: ganti nama file `.txt` menjadi `.png`, lalu unggah → "This file type is not supported."
- [ ] Pages → Main Hero: pilih gambar di atas 5 MB, Save → gambar tampil di storefront dan **tidak** ada di Media Library.
- [ ] Pages → Craftmanship: tiga slide masing-masing ±4 MB sekaligus, Save → ketiganya tersimpan.
- [ ] Pages → Catalogue: PDF 50 MB lebih ditolak; gambar bernama `.pdf` ditolak saat dipilih.
- [ ] Impor CSV biasa di Products, Stocks, dan Marketplaces tetap berjalan.
- [ ] Form karier dan kontak: file `.exe` yang diganti nama menjadi `.pdf` ditolak saat dipilih; PDF dan DOCX asli terkirim.

Setelah deploy **[OWNER]**:

- [ ] Unggah satu file di atas 100 MB di Media Library dan satu gambar di atas 5 MB di Pages. Backend tidak restart (tab Metrics di
      Render) dan kedua file terbuka. Ini juga memastikan multipart berjalan di R2, yang belum diuji: prototipe hanya memakai MinIO.

## 7. Di Luar Scope (JANGAN dikerjakan)

- Presigned URL atau upload langsung dari browser ke storage.
- Menaikkan batas katalog PDF, CSV, atau form publik (K70).
- Memeriksa isi CSV (K72).
- Menampilkan file Pages di Media Library (K71).
- Kompresi atau pengubahan ukuran gambar, melanjutkan upload yang terputus, dan pembersihan otomatis upload yang ditinggalkan.
- Memasang `@aws-sdk/*` atau paket upload lain.

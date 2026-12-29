# 30 — Bucket Privat untuk CV dan Lampiran Pesan

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **29**.
- Pola yang dipakai ulang:
  - port `FileStorage`, adapter `BunS3FileStorage`, dan env `S3_*`: [05](05-backend-katalog-media.md);
  - tabel `attachments`, use case unduhan, dan endpoint `/cv` + `/attachment`: [16](16-cms-karier-pesan-dashboard.md);
  - respons sukses berupa file tanpa envelope (K29): [00 §4](00-aturan-global.md#4-kontrak-api-envelope).
- Instruksi ini **menyempurnakan 16**: 16 melarang membuat URL publik untuk file pengunjung, tetapi file-nya masih
  tersimpan di bucket yang publik.
- Keputusan owner: **K67–K69** ([00 §13.7](00-aturan-global.md#137-keputusan-tambahan-2026-12-29-berlaku-untuk-instruksi-30)).

## 0. Ringkasan

Masalah: CV dan lampiran pesan disimpan di `S3_BUCKET`, bucket yang sama dengan gambar produk. Bucket itu harus publik supaya
gambar tampil di storefront. Akibatnya CV bisa dibuka tanpa login oleh siapa pun yang tahu URL objeknya. Di MinIO lokal,
daftar semua CV bahkan bisa dilihat tanpa login.

Perbaikan: file pengunjung pindah ke bucket kedua yang **tidak punya akses publik**. Unduhan admin tetap lewat backend.

```mermaid
flowchart LR
  P[Pengunjung] -->|form lamaran / kontak| B[Backend]
  B -->|CV, lampiran| V[(S3_PRIVATE_BUCKET<br/>tanpa akses publik)]
  B -->|gambar produk, media, PDF katalog| M[(S3_BUCKET<br/>publik)]
  A[Admin] -->|"GET /cv, /attachment (sesi + permission)"| B
  P -->|URL gambar| M
  P -. "403 / tidak punya URL" .-x V
```

| File | Bucket | Cara membuka |
|---|---|---|
| CV pelamar | **privat** (baru) | `GET /api/admin/applicants/:id/cv`, permission `applicant.read` |
| Lampiran pesan kontak | **privat** (baru) | `GET /api/admin/inquiries/:id/attachment`, permission `inquiry.read` |
| Gambar produk, Media Library, gambar CMS, PDF katalog | publik (tetap) | URL `MEDIA_PUBLIC_BASE_URL` |

Yang **tidak** berubah: endpoint, DTO, permission, skema database, object key, tampilan, dan kode aplikasi webadmin maupun
webclient. Tidak ada migrasi dan tidak ada dependency baru.

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- **K67:** CV dan lampiran pesan disimpan di bucket terpisah tanpa akses publik. Backend menolak start kalau bucket itu tidak
  diisi atau sama dengan bucket media.
- **K68:** unduhan tetap lewat backend, dengan sesi dan permission diperiksa di setiap unduhan. **Tidak** memakai presigned URL:
  tautan seperti itu bisa dibuka siapa pun yang memegangnya selama masih berlaku.
- **K69:** satu kredensial S3 untuk kedua bucket. Env baru hanya `S3_PRIVATE_BUCKET`.

### Fakta yang sudah diverifikasi (2026-12-29, jangan diulang)

Seluruh kode di instruksi ini sudah dijalankan di prototipe: `bun run verify`, test integrasi, e2e webadmin
(`applications`, `messages`), dan e2e webclient (`info`). **Salin apa adanya.**

- Sebelum perbaikan, `GET` tanpa login ke objek CV di MinIO lokal menghasilkan **200** dengan isi PDF.
- Setelah perbaikan, membaca objek maupun melihat daftar bucket privat tanpa kredensial menghasilkan **403**.
- Endpoint unduhan sudah menolak yang tidak berhak: 401 tanpa sesi, 403 tanpa permission. Test-nya sudah ada di
  `presentation/http/app.engagement.test.ts` ("CV hanya bisa diunduh admin…").
- `FileStorage` punya semua method `PrivateFileStorage`. Tanpa field `visibility`, TypeScript diam saja kalau bucket publik
  terpasang di tempat yang salah. **Jangan menghapus field itu.**
- `bun run verify` tidak menjalankan `*.int.test.ts`, dan tidak butuh MinIO.

### Asumsi (konfirmasi ke owner kalau ragu)

- Server belum pernah di-deploy, jadi tidak ada file production yang perlu dipindah. Kalau ternyata sudah ada pelamar atau
  pesan sungguhan di server, **berhenti** dan tanya sebelum deploy: file lamanya tidak akan bisa diunduh.

---

## 1. Tahap 1 — Bucket, config, dan adapter privat

Di tahap ini adapter baru belum dipakai aplikasi. Path relatif terhadap `apps/backend/` kecuali disebut lain.

1. **`docker-compose.yml`** (root), service `minio-init`. Isi `entrypoint` menjadi:

   ```yaml
   entrypoint: >
     /bin/sh -c "
     mc alias set local http://minio:9000 minioadmin minioadmin &&
     mc mb --ignore-existing local/khena-media &&
     mc mb --ignore-existing local/khena-media-test &&
     mc mb --ignore-existing local/khena-private &&
     mc mb --ignore-existing local/khena-private-test &&
     mc anonymous set download local/khena-media &&
     mc anonymous set download local/khena-media-test &&
     mc anonymous set none local/khena-private &&
     mc anonymous set none local/khena-private-test
     "
   ```

   Perbarui juga komentar di atas service itu: bucket `khena-private*` sengaja **tanpa** akses publik. Lalu jalankan
   `docker compose up -d` dan `docker compose logs minio-init`. Log harus memuat
   ``Access permission for `local/khena-private` is set to `private` ``.
2. **Env.** Tambahkan setelah baris `S3_BUCKET`:

   ```sh
   # Bucket TANPA akses publik untuk CV dan lampiran pesan (K67). Harus berbeda dari S3_BUCKET.
   S3_PRIVATE_BUCKET=khena-private
   ```

   - `.env.example` dan `.env` lokal: `khena-private`. Tanpa baris ini di `.env`, `bun run dev` gagal start.
   - `.env.test`: `khena-private-test`.
   - Tabel env di `README.md`, setelah baris `S3_BUCKET`:

     ```md
     | `S3_PRIVATE_BUCKET` | `khena-private` | Bucket **tanpa akses publik** untuk CV dan lampiran pesan (K67). Harus berbeda dari `S3_BUCKET`. e2e/test: `khena-private-test` |
     ```

3. **Config**, `src/infrastructure/config/env.ts`. Di tipe `storage` milik `AppConfig`, setelah `bucket: string;`:

   ```ts
   /** Bucket tanpa akses publik untuk CV dan lampiran pesan (K67). */
   privateBucket: string;
   ```

   Di `loadConfig`, setelah `bucket: required("S3_BUCKET"),`:

   ```ts
   privateBucket: required("S3_PRIVATE_BUCKET"),
   ```

   dan tepat setelah objek `storage` selesai:

   ```ts
   // Bucket media terbuka untuk publik: nama yang sama membuat CV bisa dibuka tanpa login (K67).
   if (storage.privateBucket === storage.bucket) {
     throw new Error("S3_PRIVATE_BUCKET must be different from S3_BUCKET");
   }
   ```

   `env.test.ts`: tambahkan `S3_PRIVATE_BUCKET: "khena-private"` ke `BASE_ENV`, lalu setelah test
   "menolak start kalau S3_BUCKET tidak ada":

   ```ts
   it("menolak start kalau bucket privat tidak ada atau sama dengan bucket publik", () => {
     delete process.env.S3_PRIVATE_BUCKET;
     expect(() => loadConfig()).toThrow("Missing env: S3_PRIVATE_BUCKET");
     process.env.S3_PRIVATE_BUCKET = process.env.S3_BUCKET;
     expect(() => loadConfig()).toThrow("S3_PRIVATE_BUCKET must be different from S3_BUCKET");
   });
   ```

   `tests/helpers/test-container.ts`: tambahkan `privateBucket: "khena-private-test"` ke `TEST_CONFIG.storage`.
4. **Port baru** `src/application/ports/private-file-storage.port.ts`:

   ```ts
   import type { StoredObject } from "./file-storage.port";

   /**
    * Penyimpanan file pengunjung yang hanya boleh dibuka admin (CV, lampiran pesan). Sengaja tanpa
    * `publicUrl`: satu-satunya jalan membacanya adalah use case unduhan yang diperiksa izinnya (K67, K68).
    */
   export interface PrivateFileStorage {
     /** Penanda tipe: `FileStorage` (bucket publik) gagal typecheck kalau dipasang di sini. */
     readonly visibility: "private";
     put(key: string, body: Uint8Array, contentType: string): Promise<void>;
     delete(key: string): Promise<void>;
     /** Baca objek; error kalau tidak ada. */
     get(key: string): Promise<StoredObject>;
   }
   ```

5. **Adapter baru** `src/infrastructure/storage/bun-s3-private-file-storage.ts`:

   ```ts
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
   ```

6. **Test integrasi** `bun-s3-private-file-storage.int.test.ts` di folder yang sama. Test ini membuktikan orang tanpa
   kredensial ditolak:

   ```ts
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
   ```

**Selesai jika:** `bun run check` lalu `bun run verify` hijau, dan dengan docker menyala
`bun run --cwd apps/backend db:reset:test` lalu `bun run --cwd apps/backend test:integration` hijau (jangan bersamaan dengan
e2e: keduanya memakai DB `khena_test`). Commit: `feat(backend): bucket privat dan adapter penyimpanan file pengunjung`.

---

## 2. Tahap 2 — CV dan lampiran memakai bucket privat

Path relatif terhadap `apps/backend/`.

1. **`src/application/career/private-attachment.ts`**: impor `PrivateFileStorage` dari `../ports/private-file-storage.port`,
   lalu ganti tipe `FileStorage` menjadi `PrivateFileStorage` di **dua** tempat: `PrivateAttachmentDeps.storage` dan parameter
   `openAttachment`. Impor `StoredObject` tetap dari `file-storage.port`. Nama field tetap `storage`, sehingga
   `career-use-cases.ts` dan `inquiry-use-cases.ts` tidak berubah.
2. **`src/container.ts`**: impor `BunS3PrivateFileStorage`, lalu:

   ```ts
   const storage = new BunS3FileStorage(config.storage);
   const privateStorage = new BunS3PrivateFileStorage(config.storage);
   // …
   const privateDeps = { storage: privateStorage, detector, ids, logger };
   // …
   downloadApplicantCv: new DownloadApplicantCvUseCase({ storage: privateStorage, uow: uow }),
   // …
   downloadAttachment: new DownloadInquiryAttachmentUseCase({
     storage: privateStorage,
     uow: uow,
   }),
   ```

   Hanya tiga tempat itu yang berubah. Semua `storage` lain (katalog, media, CMS, order, dashboard) **tetap** bucket publik.
3. **Fake baru** `tests/fakes/in-memory-private-file-storage.ts`:

   ```ts
   import type { PrivateFileStorage } from "../../src/application/ports/private-file-storage.port";
   import { InMemoryFileStorage } from "./in-memory-file-storage";

   /** Bucket privat palsu, terpisah dari `InMemoryFileStorage` (bucket publik) di container test. */
   export class InMemoryPrivateFileStorage extends InMemoryFileStorage implements PrivateFileStorage {
     readonly visibility = "private";
   }
   ```

4. **`tests/helpers/test-container.ts`**: `const privateStorage = new InMemoryPrivateFileStorage();` setelah `storage`, tiga
   perubahan yang sama dengan `container.ts`, dan `privateStorage` di objek `fakes` setelah `storage`.
5. **Test yang ada:**

   | File | Perubahan |
   |---|---|
   | `src/application/career/career-use-cases.test.ts` | Di `setup()`: `storage: container.fakes.privateStorage` dan `publicStorage: container.fakes.storage`. Setelah `expect(s.storage.objects.has(attachment?.objectKey ?? "")).toBe(true);` tambahkan `expect(s.publicStorage.objects.size).toBe(0);` |
   | `src/application/inquiry/inquiry-use-cases.test.ts` | Perubahan `setup()` yang sama. Baris `publicStorage` yang sama diletakkan **setelah** loop `for (const attachment of s.attachments.rows)` |
   | `src/application/notification/notification-triggers.test.ts` | `InMemoryFileStorage` → `InMemoryPrivateFileStorage`, termasuk impornya. Tanpa ini typecheck gagal |

6. **Pindahkan file uji lokal.** Setelah kode ini jalan, file lama di bucket publik tidak dibaca lagi tetapi masih terbuka.
   Perintah di bawah **hanya untuk MinIO lokal**. Lihat dulu isinya:

   ```sh
   docker compose exec minio mc alias set local http://localhost:9000 minioadmin minioadmin
   docker compose exec minio mc ls --recursive local/khena-media/attachments/
   ```

   Semua objek harus berada di `applicants/` atau `inquiries/`. Kalau ada yang lain, berhenti dan tanya. Kalau daftarnya
   kosong, lewati langkah ini. Kalau tidak kosong, jalankan **satu per satu** dan hapus hanya kalau `mirror` sukses:

   ```sh
   docker compose exec minio mc mirror local/khena-media/attachments local/khena-private/attachments
   docker compose exec minio mc ls --recursive local/khena-private/attachments/
   docker compose exec minio mc rm --recursive --force local/khena-media/attachments/
   ```

   Bucket test hanya berisi file buatan e2e, jadi langsung dihapus:
   `docker compose exec minio mc rm --recursive --force local/khena-media-test/attachments/`.

**Selesai jika:** `bun run check` lalu `bun run verify` hijau;
`curl -s "http://localhost:9010/khena-media?list-type=2&prefix=attachments/"` tidak memuat `<Key>`; dan
`curl -s -o /dev/null -w "%{http_code}" "http://localhost:9010/khena-private?list-type=2"` mencetak `403` (di PowerShell pakai
`curl.exe -o NUL`). Commit: `fix(backend): simpan cv dan lampiran pesan di bucket privat`.

---

## 3. Tahap 3 — E2E unduhan admin

Saat ini belum ada e2e yang mengunduh CV atau lampiran. Path relatif terhadap `apps/webadmin/`.

1. **`e2e/helpers/api.ts`**, parameter `fields` milik `publicForm`:

   ```ts
   fields: Record<string, string | { name: string; mimeType: string; buffer: Buffer }>,
   ```

2. **`e2e/applications.spec.ts` dan `e2e/messages.spec.ts`**: tambahkan impor di baris pertama dan dua konstanta setelah impor:

   ```ts
   import { readFile } from "node:fs/promises";
   // … impor yang sudah ada

   const hasObjectStorage = process.env.E2E_OBJECT_STORAGE === "1";
   const PDF = Buffer.from("%PDF-1.4\n% file uji e2e\n%%EOF\n");
   ```

3. Tambahkan di akhir `applications.spec.ts`:

   ```ts
   test("applications: CV pelamar bisa diunduh admin", async ({ page, request }) => {
     test.skip(!hasObjectStorage, "butuh MinIO di :9010 (E2E_OBJECT_STORAGE=1)");
     const name = `Pelamar CV ${Date.now()}`;
     await publicForm(request, "/careers/apply", {
       name,
       email: "pelamar.cv@example.com",
       phone: "081234567890",
       cv: { name: "cv-e2e.pdf", mimeType: "application/pdf", buffer: PDF },
     });

     await loginAsOwner(page);
     await page.goto("/applications");
     const row = page.getByRole("row", { name: new RegExp(name) });
     const [download] = await Promise.all([
       page.waitForEvent("download"),
       row.getByRole("button", { name: "Download CV" }).click(),
     ]);
     expect(download.suggestedFilename()).toBe("cv-e2e.pdf");
     expect(await readFile(await download.path())).toEqual(PDF);
   });
   ```

4. Tambahkan di akhir `messages.spec.ts`:

   ```ts
   test("messages: lampiran pesan bisa diunduh admin", async ({ page, request }) => {
     test.skip(!hasObjectStorage, "butuh MinIO di :9010 (E2E_OBJECT_STORAGE=1)");
     const subject = `Lampiran ${Date.now()}`;
     await publicForm(request, "/inquiries", {
       name: "Pengirim Lampiran",
       email: "pengirim.lampiran@example.com",
       phone: "081234567890",
       subject,
       message: "Attached is our floor plan.",
       attachment: { name: "denah-e2e.pdf", mimeType: "application/pdf", buffer: PDF },
     });

     await loginAsOwner(page);
     await page.goto("/messages");
     await page.getByText(subject).first().click();
     const [download] = await Promise.all([
       page.waitForEvent("download"),
       page.getByRole("button", { name: "denah-e2e.pdf" }).click(),
     ]);
     expect(download.suggestedFilename()).toBe("denah-e2e.pdf");
     expect(await readFile(await download.path())).toEqual(PDF);
   });
   ```

**Selesai jika:** dengan docker menyala dan `bun run dev` **mati**, `E2E_OBJECT_STORAGE=1` diset, kedua perintah ini hijau tanpa
test yang di-skip (jalankan bergantian, keduanya me-reset DB `khena_test`):

- `bun run --cwd apps/webadmin test:e2e applications.spec.ts messages.spec.ts`
- `bun run --cwd apps/webclient test:e2e info.spec.ts`

Di PowerShell: `$env:E2E_OBJECT_STORAGE = "1"` dulu. Commit: `test(webadmin): e2e unduh cv dan lampiran pesan`.

---

## 4. Tahap 4 — Deploy dan dokumentasi

1. **`render.yaml`**, setelah `S3_BUCKET`:

   ```yaml
      - key: S3_PRIVATE_BUCKET # bucket TANPA akses publik (CV, lampiran); server GAGAL start kalau kosong atau sama dengan S3_BUCKET
        sync: false
   ```

2. **`docs/deploy-render.md`**:
   - Tahap 2, baris *Object storage*: sebut **dua** bucket. Bucket media diaktifkan akses publiknya; bucket privat tidak.
     Tambahkan `S3_PRIVATE_BUCKET` ke kolom nilai yang dihasilkan. Di bawah tabel, tambahkan bagian ini:

     ```md
     ### Membuat bucket R2

     1. Buat dua bucket, mis. `khena-media` dan `khena-private`.
     2. `khena-media`: aktifkan akses publik (`r2.dev` atau custom domain).
     3. `khena-private`: **jangan** diubah. Di tab Settings, *Public Development URL* harus **Disabled** dan *Custom Domains*
        harus kosong. Isinya CV dan lampiran pesan pengunjung.
     4. Buat satu API token **Object Read & Write** yang dibatasi ke dua bucket itu saja, lalu isi ke `S3_ACCESS_KEY_ID` dan
        `S3_SECRET_ACCESS_KEY`.
     ```

   - Tahap 4, tabel `khena-backend`: tambahkan `S3_PRIVATE_BUCKET` ke baris `S3_*`.
   - Tahap 5.2, dua baris baru di akhir tabel smoke test:

     ```md
     | 12 | Kirim lamaran dengan CV PDF di halaman karier dan pesan dengan lampiran di `/contact`, lalu unduh keduanya di webadmin (Applications, Messages) | Kedua file terunduh dan bisa dibuka |
     | 13 | Di R2, buka `khena-private` dan salin key salah satu objek (`attachments/…`), lalu di jendela tanpa login buka `<MEDIA_PUBLIC_BASE_URL>/<key>` dan `https://<backend>/api/admin/applicants/<uuid acak>/cv` | Yang pertama 404, yang kedua 401. Bucket `khena-media` tidak punya folder `attachments/` |
     ```

   - Tahap 7, butir baru:

     ```md
     - **[OWNER] Env bucket privat**: buat bucketnya dan isi `S3_PRIVATE_BUCKET` (backend) **sebelum** commit instruksi 30 masuk ke
       `main`, dan pastikan token S3 mencakup bucket itu. Tanpa env, backend gagal start; tanpa izin token, kirim CV/lampiran gagal.
     ```

3. **`docs/handoff-backend.md`**, paragraf "Aturan umum" yang menyebut tabel `attachments`: tambahkan bahwa objeknya berada di
   bucket privat `S3_PRIVATE_BUCKET`, bukan bucket media (K67).
4. **`docs/instruksi/00-aturan-global.md`**, tabel di §1, baris *Object storage dev*: tambahkan `khena-private` (test:
   `khena-private-test`), tanpa akses publik.
5. Centang checklist §5 bagian lokal, lalu ubah status 30 di [README](README.md) menjadi `Selesai (<hash commit terakhir>)`.

**Selesai jika:** `bun run verify` hijau dan
`git grep -n S3_PRIVATE_BUCKET -- render.yaml docs/deploy-render.md apps/backend/.env.example apps/backend/.env.test apps/backend/README.md`
menemukan kelima file. Commit: `docs(docs): bucket privat di blueprint dan docs deploy`.

---

## 5. Checklist pengujian manual

Di lokal, dengan `bun run dev`:

- [ ] Kirim lamaran dengan CV dan pesan dengan lampiran dari webclient. Keduanya terunduh dari webadmin dengan nama file asli.
- [ ] Console MinIO (`http://localhost:9011`): file ada di `khena-private`, tidak ada di `khena-media`.
- [ ] Buka `http://localhost:9010/khena-private/<key>` di browser → `AccessDenied`.
- [ ] Logout dari webadmin, lalu buka `http://localhost:5000/api/admin/applicants/<id>/cv` → 401.
- [ ] Hapus pelamar tadi → objeknya hilang dari `khena-private`.
- [ ] Gambar produk di storefront dan Media Library tetap tampil.
- [ ] `S3_PRIVATE_BUCKET=khena-media` di `.env` → backend gagal start dengan pesan yang menyebut nama env. Kembalikan nilainya.

Setelah deploy **[OWNER]**:

- [ ] Smoke test 5.2 nomor 12 dan 13 di `docs/deploy-render.md`.

## 6. Di Luar Scope (JANGAN dikerjakan)

- Presigned URL, tautan sementara, atau tautan unduhan di email/notifikasi (K68).
- Mengembalikan object key, nama bucket, atau URL file pengunjung di respons API.
- Kredensial S3 terpisah per bucket (K69).
- Memindahkan gambar produk, Media Library, gambar CMS, atau PDF katalog ke bucket privat: semuanya memang tampil di storefront.
- Mengubah batas ukuran, tipe file, permission, atau tampilan.
- Pemindaian virus, enkripsi per file, dan penghapusan otomatis CV lama.
- Menjalankan perintah `mc` ke storage selain MinIO lokal.

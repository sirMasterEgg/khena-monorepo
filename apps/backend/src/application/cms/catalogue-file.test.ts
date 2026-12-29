import { describe, expect, it } from "bun:test";
import type { CatalogueFileData } from "@khena/shared";
import { PDFDocument } from "pdf-lib";
import { FakeClock } from "../../../tests/fakes/fake-clock";
import { FakeFileTypeDetector } from "../../../tests/fakes/fake-file-type-detector";
import { InMemoryFileStorage } from "../../../tests/fakes/in-memory-file-storage";
import { InMemoryLogger } from "../../../tests/fakes/in-memory-logger";
import { InMemoryPageRepository } from "../../../tests/fakes/in-memory-page.repository";
import { InMemoryPageUploadRepository } from "../../../tests/fakes/in-memory-page-upload.repository";
import { adminCtx } from "../../../tests/helpers/contexts";
import { PdfLibInspector } from "../../infrastructure/pdf/pdf-lib-inspector";
import { CreatePageUseCase, ListPublicPagesUseCase, UpdatePageUseCase } from "./page-use-cases";

const NOW = new Date("2026-12-11T03:00:00.000Z");
const MB = 1024 * 1024;
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]);

function setup() {
  const pages = new InMemoryPageRepository();
  const storage = new InMemoryFileStorage();
  const clock = new FakeClock(NOW);
  const deps = {
    pages,
    storage,
    uploads: new InMemoryPageUploadRepository(),
    detector: new FakeFileTypeDetector(),
    ids: { next: () => crypto.randomUUID() },
    logger: new InMemoryLogger(),
    pdf: new PdfLibInspector(),
    clock,
  };
  return {
    pages,
    storage,
    clock,
    create: new CreatePageUseCase(deps),
    update: new UpdatePageUseCase(deps),
    listPublic: new ListPublicPagesUseCase({ pages, storage }),
  };
}

async function pdfWithPages(count: number): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  for (let index = 0; index < count; index++) document.addPage();
  return await document.save();
}

/** PDF sah yang dibesarkan dengan komentar di ekor, supaya mencapai ukuran tertentu. */
async function pdfOfSize(size: number): Promise<Uint8Array> {
  const source = await pdfWithPages(1);
  const bytes = new Uint8Array(size).fill(0x61);
  bytes.set(source);
  bytes.set([0x0a, 0x25], source.byteLength);
  return bytes;
}

/** Bentuk yang dikirim admin: meta diisi sembarang nilai, backend harus mengabaikannya. */
const catalogue = (fileUrl: string, edition = "2026 Edition", thumbnailUrl?: string) =>
  JSON.stringify({
    edition,
    fileUrl,
    thumbnailUrl,
    fileName: "palsu.pdf",
    sizeBytes: 1,
    pageCount: 999,
    updatedAt: "2000-01-01",
  });

const input = (data: string, bytes?: Uint8Array, fileName = "khena.pdf") => ({
  page: "catalogue",
  section: "file",
  status: "published" as const,
  data,
  files: bytes ? [{ field: "pdf", bytes, fileName }] : [],
});

const storedOf = (row: { data: unknown } | undefined) => row?.data as CatalogueFileData;

describe("cms catalogue/file", () => {
  it("menghitung ukuran dan jumlah halaman dari file; nilai client diabaikan", async () => {
    const s = setup();
    const bytes = await pdfWithPages(3);
    await s.create.execute(input(catalogue("@file:pdf"), bytes), adminCtx());
    const stored = storedOf(s.pages.rows[0]);
    expect(stored).toEqual({
      edition: "2026 Edition",
      fileUrl: stored.fileUrl,
      fileName: "khena.pdf",
      sizeBytes: bytes.byteLength,
      pageCount: 3,
      updatedAt: NOW.toISOString(),
      thumbnailUrl: "",
    });
    expect(stored.fileUrl).toMatch(/^storage:pages\/catalogue\/file\/.+\.pdf$/);
    expect(s.storage.objects.size).toBe(1);
  });

  it("menolak PDF rusak tanpa meninggalkan file di storage", async () => {
    const s = setup();
    const broken = new TextEncoder().encode("%PDF-1.7\nbukan pdf sama sekali");
    await expect(
      s.create.execute(input(catalogue("@file:pdf"), broken), adminCtx()),
    ).rejects.toMatchObject({ code: "BAD_REQUEST", message: "invalid pdf file" });
    expect(s.pages.rows).toHaveLength(0);
    expect(s.storage.objects.size).toBe(0);
  });

  it("menerima PDF 21 MB (di atas batas assembly) dan menolak di atas 50 MB", async () => {
    const s = setup();
    await expect(
      s.create.execute(input(catalogue("@file:pdf"), await pdfOfSize(50 * MB + 1)), adminCtx()),
    ).rejects.toMatchObject({ code: "PAYLOAD_TOO_LARGE", message: "file too large" });
    expect(s.storage.objects.size).toBe(0);

    await s.create.execute(input(catalogue("@file:pdf"), await pdfOfSize(21 * MB)), adminCtx());
    expect(storedOf(s.pages.rows[0])).toMatchObject({ sizeBytes: 21 * MB, pageCount: 1 });
  });

  it("update tanpa file baru mempertahankan meta lama (URL publik dikirim balik admin)", async () => {
    const s = setup();
    const created = await s.create.execute(
      input(catalogue("@file:pdf"), await pdfWithPages(3)),
      adminCtx(),
    );
    const before = storedOf(s.pages.rows[0]);
    s.clock.advance(60_000);
    const publicUrl = (created.data as CatalogueFileData).fileUrl;
    await s.update.execute(
      { id: created.id, data: catalogue(publicUrl, "2027 Edition"), files: [] },
      adminCtx(),
    );
    expect(storedOf(s.pages.rows[0])).toEqual({ ...before, edition: "2027 Edition" });
  });

  it("update dengan file baru mengganti meta", async () => {
    const s = setup();
    const created = await s.create.execute(
      input(catalogue("@file:pdf"), await pdfWithPages(3)),
      adminCtx(),
    );
    s.clock.advance(60_000);
    await s.update.execute(
      {
        id: created.id,
        data: catalogue("@file:pdf"),
        files: [{ field: "pdf", bytes: await pdfWithPages(5), fileName: "baru.pdf" }],
      },
      adminCtx(),
    );
    expect(storedOf(s.pages.rows[0])).toMatchObject({
      fileName: "baru.pdf",
      pageCount: 5,
      updatedAt: new Date(NOW.getTime() + 60_000).toISOString(),
    });
  });

  it("menolak simpan tanpa file: kosong, URL lain, atau penanda storage buatan", async () => {
    const s = setup();
    for (const fileUrl of ["", "https://contoh.test/a.pdf", "storage:pages/catalogue/file/x.pdf"]) {
      await expect(s.create.execute(input(catalogue(fileUrl)), adminCtx())).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "catalogue file is required",
      });
    }

    const created = await s.create.execute(
      input(catalogue("@file:pdf"), await pdfWithPages(1)),
      adminCtx(),
    );
    await expect(
      s.update.execute({ id: created.id, data: catalogue(""), files: [] }, adminCtx()),
    ).rejects.toMatchObject({ message: "catalogue file is required" });
  });

  it("menolak edition kosong atau lebih dari 100 karakter", async () => {
    const s = setup();
    for (const edition of ["  ", "e".repeat(101)]) {
      await expect(
        s.create.execute(input(catalogue("@file:pdf", edition), await pdfWithPages(1)), adminCtx()),
      ).rejects.toMatchObject({ message: "invalid page data: edition" });
    }
    expect(s.storage.objects.size).toBe(0);
  });

  it("menyimpan sampul yang diupload bersama PDF dan mempertahankannya saat PDF tidak diganti", async () => {
    const s = setup();
    const created = await s.create.execute(
      {
        ...input(catalogue("@file:pdf", "2026 Edition", "@file:cover")),
        files: [
          { field: "pdf", bytes: await pdfWithPages(2), fileName: "khena.pdf" },
          { field: "cover", bytes: JPEG, fileName: "cover.jpg" },
        ],
      },
      adminCtx(),
    );
    const before = storedOf(s.pages.rows[0]);
    expect(before.thumbnailUrl).toMatch(/^storage:pages\/catalogue\/file\/.+\.jpg$/);

    const data = created.data as CatalogueFileData;
    expect(data.thumbnailUrl).toStartWith("http://storage.test/pages/catalogue/file/");
    // Kiriman client diabaikan selama PDF-nya sama.
    await s.update.execute(
      { id: created.id, data: catalogue(data.fileUrl, "2027 Edition", ""), files: [] },
      adminCtx(),
    );
    expect(storedOf(s.pages.rows[0]).thumbnailUrl).toBe(before.thumbnailUrl ?? "");
  });

  it("PDF baru tanpa sampul membuang sampul lama, dan penanda buatan client ditolak", async () => {
    const s = setup();
    const created = await s.create.execute(
      {
        ...input(catalogue("@file:pdf", "2026 Edition", "@file:cover")),
        files: [
          { field: "pdf", bytes: await pdfWithPages(1), fileName: "a.pdf" },
          { field: "cover", bytes: JPEG, fileName: "cover.jpg" },
        ],
      },
      adminCtx(),
    );
    const old = storedOf(s.pages.rows[0]).thumbnailUrl ?? "";
    await s.update.execute(
      {
        id: created.id,
        data: catalogue("@file:pdf", "2026 Edition", old),
        files: [{ field: "pdf", bytes: await pdfWithPages(1), fileName: "b.pdf" }],
      },
      adminCtx(),
    );
    expect(storedOf(s.pages.rows[0]).thumbnailUrl).toBe("");
  });

  it("daftar publik mengembalikan fileUrl berupa URL publik", async () => {
    const s = setup();
    await s.create.execute(input(catalogue("@file:pdf"), await pdfWithPages(1)), adminCtx());
    const [row] = await s.listPublic.execute({ page: "catalogue", section: "file" });
    expect(storedOf(row).fileUrl).toStartWith("http://storage.test/pages/catalogue/file/");
  });
});

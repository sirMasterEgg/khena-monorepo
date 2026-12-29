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

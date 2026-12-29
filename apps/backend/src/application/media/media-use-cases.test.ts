import { describe, expect, it } from "bun:test";
import { adminCtx } from "../../../tests/helpers/contexts";
import { createTestContainer } from "../../../tests/helpers/test-container";

const ctx = adminCtx();
const PNG = new Uint8Array([0x89, 1, 2, 3]);

function setup() {
  const container = createTestContainer();
  return { container, uc: container.useCases.media, fakes: container.fakes };
}

describe("folder", () => {
  it("membuat folder bertingkat, menolak duplikat dan nama tidak valid", async () => {
    const { uc } = setup();
    const products = await uc.createFolder.execute({ name: "products", parentPath: "/" }, ctx);
    const sofa = await uc.createFolder.execute({ name: "sofa", parentPath: "/products/" }, ctx);
    expect(products.path).toBe("/products");
    expect(sofa.path).toBe("/products/sofa");
    await expect(
      uc.createFolder.execute({ name: "sofa", parentPath: "/products" }, ctx),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      uc.createFolder.execute({ name: "a/b", parentPath: "/" }, ctx),
    ).rejects.toMatchObject({ code: "BAD_REQUEST", message: "invalid folder name" });
    await expect(
      uc.createFolder.execute({ name: "x", parentPath: "/tidak-ada" }, ctx),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("rename folder memperbarui path semua turunan", async () => {
    const { uc } = setup();
    const products = await uc.createFolder.execute({ name: "products", parentPath: "/" }, ctx);
    await uc.createFolder.execute({ name: "sofa", parentPath: "/products" }, ctx);
    await uc.updateFolder.execute({ id: products.id, name: "catalog" }, ctx);
    const browse = await uc.browse.execute({ path: "/catalog", page: 1, limit: 20 });
    expect(browse.folders.map((folder) => folder.path)).toEqual(["/catalog/sofa"]);
    await expect(
      uc.browse.execute({ path: "/products", page: 1, limit: 20 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("tidak boleh memindahkan folder ke dalam dirinya", async () => {
    const { uc } = setup();
    const a = await uc.createFolder.execute({ name: "a", parentPath: "/" }, ctx);
    const b = await uc.createFolder.execute({ name: "b", parentPath: "/a" }, ctx);
    await expect(uc.updateFolder.execute({ id: a.id, parentId: b.id }, ctx)).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("hapus folder menghapus sub folder dan media di dalamnya", async () => {
    const { uc, fakes } = setup();
    const a = await uc.createFolder.execute({ name: "a", parentPath: "/" }, ctx);
    await uc.createFolder.execute({ name: "b", parentPath: "/a" }, ctx);
    await uc.uploadDirect.execute(
      { bytes: PNG, originalName: "x.png", claimedMime: "image/png", path: "/a/b" },
      ctx,
    );
    await uc.deleteFolder.execute({ id: a.id }, ctx);
    expect((await uc.browse.execute({ path: "/", page: 1, limit: 20 })).folders).toHaveLength(0);
    expect(fakes.access.mediaStore.media.every((file) => file.deletedAt)).toBe(true);
    expect(fakes.storage.deleted).toHaveLength(0); // objek storage tidak dihapus
  });
});

describe("upload langsung", () => {
  it("menyimpan file, tipe dari isi, object key media/yyyy/mm/id.ext", async () => {
    const { uc, fakes } = setup();
    const file = await uc.uploadDirect.execute(
      {
        bytes: PNG,
        originalName: "Sofa Alpha.png",
        claimedMime: "image/png",
        path: "/",
        altText: " sofa ",
      },
      ctx,
    );
    expect(file.objectKey).toMatch(/^media\/2026\/12\/[^/]+\.png$/);
    expect(file.altText).toBe("sofa");
    expect(file.status).toBe("ready");
    expect(fakes.storage.objects.has(file.objectKey)).toBe(true);
  });

  it("menolak tipe tidak dikenal, kategori klaim beda, dan file terlalu besar", async () => {
    const { uc } = setup();
    await expect(
      uc.uploadDirect.execute(
        {
          bytes: new Uint8Array([1, 2]),
          originalName: "x.bin",
          claimedMime: "image/png",
          path: "/",
        },
        ctx,
      ),
    ).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });
    await expect(
      uc.uploadDirect.execute(
        { bytes: PNG, originalName: "x.png", claimedMime: "video/mp4", path: "/" },
        ctx,
      ),
    ).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });
    const big = new Uint8Array(10 * 1024 * 1024 + 1);
    big[0] = 0x89;
    await expect(
      uc.uploadDirect.execute(
        { bytes: big, originalName: "x.png", claimedMime: "image/png", path: "/" },
        ctx,
      ),
    ).rejects.toMatchObject({ code: "PAYLOAD_TOO_LARGE" });
  });

  it("insert gagal → objek yang sudah ter-upload dihapus", async () => {
    const { uc, fakes } = setup();
    fakes.access.media.create = async () => {
      throw new Error("db down");
    };
    await expect(
      uc.uploadDirect.execute(
        { bytes: PNG, originalName: "x.png", claimedMime: "image/png", path: "/" },
        ctx,
      ),
    ).rejects.toThrow("db down");
    expect(fakes.storage.deleted).toHaveLength(1);
  });
});

describe("upload multipart", () => {
  it("init → part → complete menghasilkan file ready dan browse hanya menampilkan ready", async () => {
    const { uc, fakes } = setup();
    const init = await uc.multipartInit.execute(
      { fileName: "foto.html", mimeType: "image/png", sizeBytes: 11 * 1024 * 1024, path: "/" },
      ctx,
    );
    expect(init.partSize).toBe(10 * 1024 * 1024);
    expect((await uc.browse.execute({ path: "/", page: 1, limit: 20 })).files.items).toHaveLength(
      0,
    );
    const p1 = await uc.multipartPart.execute({
      mediaId: init.mediaId,
      partNumber: 1,
      bytes: new Uint8Array([0x89, 1]),
    });
    const p2 = await uc.multipartPart.execute({
      mediaId: init.mediaId,
      partNumber: 2,
      bytes: new Uint8Array([2]),
    });
    const done = await uc.multipartComplete.execute(
      { mediaId: init.mediaId, parts: [p2, p1] },
      ctx,
    );
    expect(done.status).toBe("ready");
    expect(done.sizeBytes).toBe(3);
    // Ekstensi dari tipe, bukan nama: objek .html di bucket publik akan dibuka browser sebagai halaman.
    expect(done.objectKey).toEndWith(".png");
    expect(fakes.storage.objects.get(done.objectKey)?.body).toEqual(new Uint8Array([0x89, 1, 2]));
    expect((await uc.browse.execute({ path: "/", page: 1, limit: 20 })).files.items).toHaveLength(
      1,
    );
  });

  it("mime tidak diizinkan, ukuran melebihi batas, isi tidak sesuai", async () => {
    const { uc, fakes } = setup();
    await expect(
      uc.multipartInit.execute(
        { fileName: "a.exe", mimeType: "application/x-msdownload", sizeBytes: 1, path: "/" },
        ctx,
      ),
    ).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });
    await expect(
      uc.multipartInit.execute(
        { fileName: "a.mp4", mimeType: "video/mp4", sizeBytes: 500 * 1024 * 1024 + 1, path: "/" },
        ctx,
      ),
    ).rejects.toMatchObject({ code: "PAYLOAD_TOO_LARGE" });
    const init = await uc.multipartInit.execute(
      { fileName: "a.png", mimeType: "image/png", sizeBytes: 1, path: "/" },
      ctx,
    );
    // Isi palsu dan tipe yang berbeda dari init sama-sama ditolak di part pertama.
    for (const bytes of [new Uint8Array([9]), new Uint8Array([0xff])]) {
      await expect(
        uc.multipartPart.execute({ mediaId: init.mediaId, partNumber: 1, bytes }),
      ).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });
    }
    expect(fakes.storage.objects.size).toBe(0);
  });

  it("abort menghapus baris pending; part untuk upload yang tidak ada → 404", async () => {
    const { uc } = setup();
    const init = await uc.multipartInit.execute(
      { fileName: "a.png", mimeType: "image/png", sizeBytes: 1, path: "/" },
      ctx,
    );
    await uc.multipartAbort.execute({ mediaId: init.mediaId }, ctx);
    await expect(
      uc.multipartPart.execute({ mediaId: init.mediaId, partNumber: 1, bytes: PNG }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("file", () => {
  it("update nama/alt/pindah folder; hapus ditolak bila dipakai", async () => {
    const { uc, fakes } = setup();
    const folder = await uc.createFolder.execute({ name: "x", parentPath: "/" }, ctx);
    const file = await uc.uploadDirect.execute(
      { bytes: PNG, originalName: "a.png", claimedMime: "image/png", path: "/" },
      ctx,
    );
    const moved = await uc.updateFile.execute(
      { id: file.id, name: "b.png", altText: "  ", folderId: folder.id },
      ctx,
    );
    expect(moved).toMatchObject({ name: "b.png", altText: null, folderPath: "/x" });
    fakes.access.mediaStore.inUse.add(file.id);
    await expect(uc.deleteFile.execute({ id: file.id }, ctx)).rejects.toMatchObject({
      code: "CONFLICT",
      message: "media is in use",
    });
    fakes.access.mediaStore.inUse.clear();
    await uc.deleteFile.execute({ id: file.id }, ctx);
    await expect(uc.getFile.execute({ id: file.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("download mengembalikan isi objek", async () => {
    const { uc } = setup();
    const file = await uc.uploadDirect.execute(
      { bytes: PNG, originalName: "a.png", claimedMime: "image/png", path: "/" },
      ctx,
    );
    const { object } = await uc.downloadFile.execute({ id: file.id });
    expect(object.sizeBytes).toBe(4);
  });
});

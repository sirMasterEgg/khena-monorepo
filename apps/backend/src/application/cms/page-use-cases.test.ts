import { describe, expect, it } from "bun:test";
import { FakeClock } from "../../../tests/fakes/fake-clock";
import { FakeFileTypeDetector } from "../../../tests/fakes/fake-file-type-detector";
import { InMemoryFileStorage } from "../../../tests/fakes/in-memory-file-storage";
import { InMemoryLogger } from "../../../tests/fakes/in-memory-logger";
import { InMemoryPageRepository } from "../../../tests/fakes/in-memory-page.repository";
import { InMemoryPageUploadRepository } from "../../../tests/fakes/in-memory-page-upload.repository";
import { adminCtx } from "../../../tests/helpers/contexts";
import { PdfLibInspector } from "../../infrastructure/pdf/pdf-lib-inspector";
import {
  CreatePageUseCase,
  GetPageUseCase,
  ListPagesUseCase,
  ListPublicPagesUseCase,
  UpdatePageUseCase,
} from "./page-use-cases";

function setup() {
  const pages = new InMemoryPageRepository();
  const storage = new InMemoryFileStorage();
  const logger = new InMemoryLogger();
  const ids = { next: () => crypto.randomUUID() };
  const deps = {
    pages,
    storage,
    uploads: new InMemoryPageUploadRepository(),
    detector: new FakeFileTypeDetector(),
    ids,
    logger,
    pdf: new PdfLibInspector(),
    clock: new FakeClock(),
  };
  return {
    pages,
    storage,
    create: new CreatePageUseCase(deps),
    update: new UpdatePageUseCase(deps),
    list: new ListPagesUseCase({ pages, storage }),
    get: new GetPageUseCase({ pages, storage }),
    listPublic: new ListPublicPagesUseCase({ pages, storage }),
  };
}

/** Isi `data.image` dari satu baris (test gagal bila bukan string). */
/** URL (atau penanda) gambar hero: `data.image.url`. */
function imageOf(row: { data: unknown } | undefined): string {
  const image = (row?.data as { image?: { url?: unknown } } | undefined)?.image?.url;
  if (typeof image !== "string") throw new Error("image url is not a string");
  return image;
}

const jpeg = (size = 10) => new Uint8Array(size).fill(0xff);
const pdf = (size = 10) => new Uint8Array(size).fill(0x25);
const text = new Uint8Array([1, 2, 3]);

const hero = (url: string, alt = "a") =>
  JSON.stringify({
    eyebrow: "e",
    headline: "h",
    image: { url, alt },
    ctaLabel: "c",
    ctaHref: "/x",
  });

const faq = (answer = "a") =>
  JSON.stringify({
    items: [{ id: "1", question: "q", answer, category: "c", updatedAt: "2026-12-01" }],
  });

describe("cms.page.create", () => {
  it("menyimpan alt hero apa adanya di samping storage key (@file:f0)", async () => {
    const s = setup();
    await s.create.execute(
      {
        page: "home",
        section: "bottomHero",
        status: "published",
        data: hero("@file:f0", "Ruang keluarga"),
        files: [{ field: "f0", bytes: jpeg() }],
      },
      adminCtx(),
    );
    expect((s.pages.rows[0]?.data as { image?: unknown } | undefined)?.image).toEqual({
      url: expect.stringMatching(/^storage:pages\/home\/bottomHero\/.+\.jpg$/),
      alt: "Ruang keluarga",
    });
  });

  it("mengganti penanda @file dengan storage key lalu mengubahnya jadi URL saat dibaca", async () => {
    const s = setup();
    const created = await s.create.execute(
      {
        page: "home",
        section: "mainHero",
        status: "published",
        data: hero("@file:hero"),
        files: [{ field: "hero", bytes: jpeg() }],
      },
      adminCtx(),
    );
    const image = imageOf(s.pages.rows[0]);
    expect(image).toMatch(/^storage:pages\/home\/mainHero\/.+\.jpg$/);
    expect(s.storage.objects.has(image.slice("storage:".length))).toBe(true);
    expect((created.data as { image: unknown }).image).toEqual({
      url: `http://storage.test/${image.slice("storage:".length)}`,
      alt: "a",
    });
    expect(created.createdBy).toBe("admin:admin-1");
  });

  it("menolak kombinasi page/section yang tidak dikenal (400)", async () => {
    const s = setup();
    const run = (page: string, section: string) =>
      s.create.execute({ page, section, status: "draft", data: "{}", files: [] }, adminCtx());
    await expect(run("home", "footer")).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(run("blog", "items")).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(run("constructor", "items")).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("menolak kombinasi yang sudah ada (409)", async () => {
    const s = setup();
    const input = {
      page: "faq",
      section: "items",
      status: "draft" as const,
      data: faq(),
      files: [],
    };
    await s.create.execute(input, adminCtx());
    await expect(s.create.execute(input, adminCtx())).rejects.toMatchObject({
      code: "CONFLICT",
      message: "page section already exists",
    });
  });

  it("menolak JSON rusak dan bentuk data yang salah", async () => {
    const s = setup();
    const run = (data: string) =>
      s.create.execute(
        { page: "faq", section: "items", status: "draft", data, files: [] },
        adminCtx(),
      );
    await expect(run("{bukan json")).rejects.toMatchObject({ message: "data is not valid JSON" });
    await expect(run(JSON.stringify({ items: [{ id: 1 }] }))).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("menolak penanda tanpa file, dan file yang tidak dirujuk", async () => {
    const s = setup();
    await expect(
      s.create.execute(
        {
          page: "home",
          section: "mainHero",
          status: "draft",
          data: hero("@file:hero"),
          files: [],
        },
        adminCtx(),
      ),
    ).rejects.toMatchObject({ message: "no file uploaded for hero" });
    await expect(
      s.create.execute(
        {
          page: "home",
          section: "mainHero",
          status: "draft",
          data: hero("https://example.com/a.jpg"),
          files: [{ field: "extra", bytes: jpeg() }],
        },
        adminCtx(),
      ),
    ).rejects.toMatchObject({ message: "file not referenced in data: extra" });
    expect(s.storage.objects.size).toBe(0);
  });

  it("menolak tipe file tidak didukung (415) dan ukuran berlebih (413)", async () => {
    const s = setup();
    const run = (bytes: Uint8Array) =>
      s.create.execute(
        {
          page: "home",
          section: "mainHero",
          status: "draft",
          data: hero("@file:hero"),
          files: [{ field: "hero", bytes }],
        },
        adminCtx(),
      );
    await expect(run(text)).rejects.toMatchObject({ message: "unsupported file type" });
    // PDF bukan gambar: ditolak untuk section selain assembly/manuals.
    await expect(run(pdf())).rejects.toMatchObject({ message: "unsupported file type" });
    await expect(run(jpeg(5 * 1024 * 1024 + 1))).rejects.toMatchObject({
      message: "file too large",
    });
    await expect(run(new Uint8Array())).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(s.storage.objects.size).toBe(0);
  });

  it("assembly/manuals menerima PDF sampai 20 MB", async () => {
    const s = setup();
    const data = JSON.stringify({
      manuals: [
        {
          id: "1",
          fileUrl: "@file:manual",
          fileName: "m.pdf",
          fileSize: "1 MB",
          productSku: "",
          productName: "Kursi",
          updatedAt: "2026-12-01",
        },
      ],
    });
    const created = await s.create.execute(
      {
        page: "assembly",
        section: "manuals",
        status: "published",
        data,
        files: [{ field: "manual", bytes: pdf(10 * 1024 * 1024) }],
      },
      adminCtx(),
    );
    expect(JSON.stringify(created.data)).toContain("http://storage.test/pages/assembly/manuals/");
    await expect(
      s.create.execute(
        {
          page: "assembly",
          section: "manuals",
          status: "draft",
          data,
          files: [{ field: "manual", bytes: pdf(21 * 1024 * 1024) }],
        },
        adminCtx(),
      ),
    ).rejects.toMatchObject({ message: expect.any(String) });
  });

  it("menghapus upload bila penyimpanan baris gagal", async () => {
    const s = setup();
    s.pages.create = async () => {
      throw new Error("db down");
    };
    await expect(
      s.create.execute(
        {
          page: "home",
          section: "mainHero",
          status: "draft",
          data: hero("@file:hero"),
          files: [{ field: "hero", bytes: jpeg() }],
        },
        adminCtx(),
      ),
    ).rejects.toThrow("db down");
    expect(s.storage.objects.size).toBe(0);
  });
});

describe("cms.page.update", () => {
  async function seeded() {
    const s = setup();
    const created = await s.create.execute(
      {
        page: "home",
        section: "mainHero",
        status: "draft",
        data: hero("@file:hero"),
        files: [{ field: "hero", bytes: jpeg() }],
      },
      adminCtx(),
    );
    return { s, created };
  }

  it("data menggantikan seluruh isi; URL gambar lama kembali menjadi penanda storage", async () => {
    const { s, created } = await seeded();
    const oldUrl = (created.data as { image: { url: string } }).image.url;
    const keyBefore = oldUrl.replace("http://storage.test/", "");
    const updated = await s.update.execute(
      {
        id: created.id,
        data: JSON.stringify({
          eyebrow: "baru",
          headline: "h",
          image: { url: oldUrl, alt: "baru" },
          ctaLabel: "c",
          ctaHref: "/x",
        }),
        files: [],
      },
      adminCtx("admin-2"),
    );
    expect((s.pages.rows[0]?.data as { image?: unknown } | undefined)?.image).toEqual({
      url: `storage:${keyBefore}`,
      alt: "baru",
    });
    expect((updated.data as { eyebrow: string }).eyebrow).toBe("baru");
    expect(updated.updatedBy).toBe("admin:admin-2");
  });

  it("mengganti gambar tidak menghapus objek lama dari storage", async () => {
    const { s, created } = await seeded();
    await s.update.execute(
      { id: created.id, data: hero("@file:new"), files: [{ field: "new", bytes: jpeg(20) }] },
      adminCtx(),
    );
    expect(s.storage.objects.size).toBe(2);
    expect(s.storage.deleted).toEqual([]);
  });

  it("mengubah status saja tanpa menyentuh data", async () => {
    const { s, created } = await seeded();
    const before = s.pages.rows[0]?.data;
    const updated = await s.update.execute(
      { id: created.id, status: "published", files: [] },
      adminCtx(),
    );
    expect(updated.status).toBe("published");
    expect(s.pages.rows[0]?.data).toEqual(before);
  });

  it("page dan section tidak boleh diubah; id tidak ada 404; file tanpa data ditolak", async () => {
    const { s, created } = await seeded();
    await expect(
      s.update.execute({ id: created.id, section: "bottomHero", files: [] }, adminCtx()),
    ).rejects.toMatchObject({ message: "page and section cannot be changed" });
    await expect(
      s.update.execute({ id: crypto.randomUUID(), status: "draft", files: [] }, adminCtx()),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      s.update.execute({ id: created.id, files: [{ field: "x", bytes: jpeg() }] }, adminCtx()),
    ).rejects.toMatchObject({ message: "files require data" });
  });

  it("tanpa perubahan tidak menyentuh baris", async () => {
    const { s, created } = await seeded();
    const before = s.pages.rows[0]?.updatedAt;
    await s.update.execute({ id: created.id, files: [] }, adminCtx());
    expect(s.pages.rows[0]?.updatedAt).toBe(before);
  });
});

describe("cms.page.list / cms.page.get / cms.public_page.list", () => {
  it("admin melihat draft; publik hanya published dan tanpa field audit", async () => {
    const s = setup();
    await s.create.execute(
      { page: "faq", section: "items", status: "draft", data: faq(), files: [] },
      adminCtx(),
    );
    await s.create.execute(
      { page: "care", section: "items", status: "published", data: faq("rawat"), files: [] },
      adminCtx(),
    );
    expect((await s.list.execute({})).map((p) => p.page)).toEqual(["care", "faq"]);
    expect(await s.list.execute({ page: "faq" })).toHaveLength(1);

    const publicRows = await s.listPublic.execute({});
    expect(publicRows).toHaveLength(1);
    expect(publicRows[0]).toMatchObject({ page: "care", section: "items" });
    expect(Object.keys(publicRows[0] ?? {}).sort()).toEqual(["data", "id", "page", "section"]);
    expect(await s.listPublic.execute({ page: "faq" })).toEqual([]);
  });

  it("publik menerima URL storage pada data; get 404 untuk id tak dikenal", async () => {
    const s = setup();
    await s.create.execute(
      {
        page: "home",
        section: "mainHero",
        status: "published",
        data: hero("@file:hero"),
        files: [{ field: "hero", bytes: jpeg() }],
      },
      adminCtx(),
    );
    const [row] = await s.listPublic.execute({ page: "home", section: "mainHero" });
    expect(imageOf(row)).toStartWith("http://storage.test/pages/home/");
    await expect(s.get.execute({ id: crypto.randomUUID() })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

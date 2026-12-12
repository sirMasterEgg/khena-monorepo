import { describe, expect, it } from "bun:test";
import {
  assertKnownPageSection,
  assertValidPageContent,
  collectFileMarkers,
  isKnownPageSection,
  mapStrings,
  maxBytesFor,
  normalizeStorageUrls,
  pageObjectKey,
  replaceFileMarkers,
  resolveStorageMarkers,
} from "./page";

describe("kombinasi page + section", () => {
  it("mengenali kombinasi PageContentMap dan menolak yang lain", () => {
    expect(isKnownPageSection("home", "mainHero")).toBe(true);
    expect(isKnownPageSection("faq", "items")).toBe(true);
    expect(isKnownPageSection("assembly", "manuals")).toBe(true);
    expect(isKnownPageSection("home", "items")).toBe(false);
    expect(isKnownPageSection("about", "hero")).toBe(false);
    expect(isKnownPageSection("constructor", "toString")).toBe(false);
    expect(() => assertKnownPageSection("home", "nope")).toThrow("unknown page section");
  });
});

describe("batas file", () => {
  it("gambar 5 MB di semua section; PDF 20 MB hanya di assembly/manuals", () => {
    expect(maxBytesFor("home", "mainHero", "image/webp")).toBe(5 * 1024 * 1024);
    expect(maxBytesFor("assembly", "manuals", "application/pdf")).toBe(20 * 1024 * 1024);
    expect(maxBytesFor("home", "mainHero", "application/pdf")).toBeNull();
    expect(maxBytesFor("home", "mainHero", "image/gif")).toBeNull();
  });

  it("PDF katalog sampai 50 MB, PDF assembly tetap 20 MB", () => {
    expect(maxBytesFor("catalogue", "file", "application/pdf")).toBe(50 * 1024 * 1024);
    expect(maxBytesFor("assembly", "manuals", "application/pdf")).toBe(20 * 1024 * 1024);
  });

  it("object key mengikuti pages/<page>/<section>/<id>.<ext>", () => {
    expect(pageObjectKey("home", "mainHero", "abc", "webp")).toBe("pages/home/mainHero/abc.webp");
  });
});

describe("penanda file dan storage", () => {
  const data = {
    image: "@file:hero",
    slides: [{ image: "@file:s1" }, { image: "@file:hero" }, { image: "https://x/y.png" }],
    n: 1,
    ok: null,
  };

  it("collectFileMarkers: unik dan urut kemunculan", () => {
    expect(collectFileMarkers(data)).toEqual(["hero", "s1"]);
    expect(collectFileMarkers({ a: "teks biasa" })).toEqual([]);
  });

  it("replaceFileMarkers mengganti ke storage:<key>, melempar kalau tidak ada file", () => {
    const keys = new Map([
      ["hero", "pages/home/mainHero/1.png"],
      ["s1", "pages/home/mainHero/2.png"],
    ]);
    expect(replaceFileMarkers(data, keys)).toEqual({
      image: "storage:pages/home/mainHero/1.png",
      slides: [
        { image: "storage:pages/home/mainHero/2.png" },
        { image: "storage:pages/home/mainHero/1.png" },
        { image: "https://x/y.png" },
      ],
      n: 1,
      ok: null,
    });
    expect(() => replaceFileMarkers(data, new Map())).toThrow("no file uploaded for hero");
  });

  it("resolveStorageMarkers dan normalizeStorageUrls saling berkebalikan", () => {
    const stored = {
      image: "storage:pages/home/mainHero/1.png",
      list: ["storage:pages/a/b/2.pdf"],
    };
    const url = (key: string) => `https://cdn.test/${key}`;
    const resolved = resolveStorageMarkers(stored, url);
    expect(resolved).toEqual({
      image: "https://cdn.test/pages/home/mainHero/1.png",
      list: ["https://cdn.test/pages/a/b/2.pdf"],
    });
    expect(normalizeStorageUrls(resolved, "https://cdn.test/")).toEqual(stored);
    // URL luar atau bukan milik modul pages tidak diubah.
    expect(
      normalizeStorageUrls(
        { a: "https://cdn.test/media/x.png", b: "https://lain/pages/x" },
        "https://cdn.test/",
      ),
    ).toEqual({
      a: "https://cdn.test/media/x.png",
      b: "https://lain/pages/x",
    });
  });

  it("mapStrings menolak JSON yang terlalu dalam", () => {
    let deep: unknown = "x";
    for (let i = 0; i < 25; i += 1) deep = { a: deep };
    expect(() => mapStrings(deep, (s) => s)).toThrow("data is nested too deeply");
  });
});

describe("assertValidPageContent", () => {
  const hero = {
    eyebrow: "e",
    headline: "h",
    image: { url: "", alt: "a" },
    ctaLabel: "c",
    ctaHref: "/x",
  };

  it("menerima bentuk yang benar untuk tiap jenis section", () => {
    expect(() => assertValidPageContent("home", "mainHero", hero)).not.toThrow();
    expect(() =>
      assertValidPageContent("home", "craftmanship", {
        eyebrow: "e",
        slides: [{ title: "t", body: "b", image: "@file:s" }],
        intervalMs: 3000,
        ctaLabel: "c",
        ctaHref: "/",
      }),
    ).not.toThrow();
    expect(() =>
      assertValidPageContent("home", "signatureCollection", {
        title: "t",
        image: { url: "", alt: "a" },
      }),
    ).not.toThrow();
    expect(() =>
      assertValidPageContent("home", "designedForLife", { productIds: ["p1"] }),
    ).not.toThrow();
    expect(() =>
      assertValidPageContent("faq", "items", {
        items: [{ id: "1", question: "q", answer: "a", category: "", updatedAt: "2026-01-01" }],
      }),
    ).not.toThrow();
    expect(() => assertValidPageContent("assembly", "manuals", { manuals: [] })).not.toThrow();
    expect(() =>
      assertValidPageContent("contract", "projects", {
        projects: [
          { id: "1", field: "f", description: "d", status: "draft", updatedAt: "2026-01-01" },
        ],
      }),
    ).not.toThrow();
  });

  it("menolak hero lama yang menyimpan image sebagai string", () => {
    for (const section of ["mainHero", "bottomHero"]) {
      expect(() => assertValidPageContent("home", section, { ...hero, image: "" })).toThrow(
        "invalid page data: image",
      );
    }
  });

  it("menolak field hilang, tipe salah, dan status proyek tidak dikenal dengan path-nya", () => {
    expect(() => assertValidPageContent("home", "mainHero", { ...hero, headline: 1 })).toThrow(
      "invalid page data: headline",
    );
    expect(() => assertValidPageContent("home", "mainHero", null)).toThrow("invalid page data");
    expect(() =>
      assertValidPageContent("faq", "items", { items: [{ id: "1", question: "q" }] }),
    ).toThrow("invalid page data: items[0].answer");
    expect(() =>
      assertValidPageContent("contract", "projects", {
        projects: [{ id: "1", field: "f", description: "d", status: "archived", updatedAt: "x" }],
      }),
    ).toThrow("invalid page data: projects[0].status");
    expect(() =>
      assertValidPageContent("home", "craftmanship", {
        eyebrow: "e",
        slides: [],
        intervalMs: 0,
        ctaLabel: "c",
        ctaHref: "/",
      }),
    ).toThrow("invalid page data: intervalMs");
  });

  it("kombinasi tidak dikenal ditolak lebih dulu", () => {
    expect(() => assertValidPageContent("about", "hero", {})).toThrow("unknown page section");
  });
});

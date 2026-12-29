import { PAGE_SECTIONS, type PageStatus } from "@khena/shared";
import { BusinessRuleError } from "../shared/errors";
import { UPLOAD_MARKER } from "./page-upload";

export interface Page {
  id: string;
  page: string;
  section: string;
  status: PageStatus;
  /** Bentuk mengikuti `PageContentMap`; gambar/file tersimpan sebagai `storage:<objectKey>`. */
  data: unknown;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
}

/** Penanda upload di dalam `data` yang dikirim admin: `@file:<namaFieldMultipart>`. */
export const FILE_MARKER = "@file:";
/** Penanda object key di dalam `data` yang tersimpan: `storage:<objectKey>`. */
export const STORAGE_MARKER = "storage:";

const MAX_JSON_DEPTH = 20;

export const MAX_PAGE_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_PAGE_PDF_BYTES = 20 * 1024 * 1024;
export const MAX_CATALOGUE_PDF_BYTES = 50 * 1024 * 1024;
export const PAGE_IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PAGE_PDF_MIME = "application/pdf";

export function isKnownPageSection(page: string, section: string): boolean {
  if (!Object.hasOwn(PAGE_SECTIONS, page)) return false;
  const sections: readonly string[] =
    (PAGE_SECTIONS as Record<string, readonly string[]>)[page] ?? [];
  return sections.includes(section);
}

export function assertKnownPageSection(page: string, section: string): void {
  if (!isKnownPageSection(page, section)) throw new BusinessRuleError("unknown page section");
}

export function isCatalogueFile(page: string, section: string): boolean {
  return page === "catalogue" && section === "file";
}

/** Hanya section assembly/manuals dan catalogue/file yang menerima PDF. */
export function allowsPdf(page: string, section: string): boolean {
  return (page === "assembly" && section === "manuals") || isCatalogueFile(page, section);
}

/** Batas ukuran per tipe terdeteksi, atau null kalau tipe tidak diizinkan untuk section ini. */
export function maxBytesFor(page: string, section: string, mime: string): number | null {
  if ((PAGE_IMAGE_MIMES as readonly string[]).includes(mime)) return MAX_PAGE_IMAGE_BYTES;
  if (mime === PAGE_PDF_MIME && allowsPdf(page, section)) {
    return isCatalogueFile(page, section) ? MAX_CATALOGUE_PDF_BYTES : MAX_PAGE_PDF_BYTES;
  }
  return null;
}

/** Upload bertahap (K71): gambar di semua section, PDF hanya di manual perakitan. Katalog lewat satu request (K70). */
export function allowsChunkedUpload(page: string, section: string, mime: string): boolean {
  return !isCatalogueFile(page, section) && maxBytesFor(page, section, mime) !== null;
}

export function pageObjectPrefix(page: string, section: string): string {
  return `pages/${page}/${section}/`;
}

export function pageObjectKey(page: string, section: string, id: string, ext: string): string {
  return `${pageObjectPrefix(page, section)}${id}.${ext}`;
}

/** Menerapkan `fn` ke setiap string di dalam JSON (objek/array bersarang), mengembalikan salinan. */
export function mapStrings(value: unknown, fn: (s: string) => string, depth = 0): unknown {
  if (depth > MAX_JSON_DEPTH) throw new BusinessRuleError("data is nested too deeply");
  if (typeof value === "string") return fn(value);
  if (Array.isArray(value)) return value.map((item) => mapStrings(item, fn, depth + 1));
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, mapStrings(item, fn, depth + 1)]),
    );
  }
  return value;
}

/** Nama field upload yang dirujuk `data`, unik, urut kemunculan. */
export function collectFileMarkers(data: unknown): string[] {
  const found: string[] = [];
  mapStrings(data, (s) => {
    if (s.startsWith(FILE_MARKER)) {
      const name = s.slice(FILE_MARKER.length);
      if (!found.includes(name)) found.push(name);
    }
    return s;
  });
  return found;
}

/** Id upload bertahap yang dirujuk `data` lewat `@upload:<id>`, unik, urut kemunculan. */
export function collectUploadIds(data: unknown): string[] {
  const found = new Set<string>();
  mapStrings(data, (s) => {
    if (s.startsWith(UPLOAD_MARKER)) found.add(s.slice(UPLOAD_MARKER.length));
    return s;
  });
  return [...found];
}

/** `@upload:<id>` → `storage:<objectKey>`. */
export function replaceUploadMarkers(data: unknown, keys: ReadonlyMap<string, string>): unknown {
  return mapStrings(data, (s) => {
    if (!s.startsWith(UPLOAD_MARKER)) return s;
    const key = keys.get(s.slice(UPLOAD_MARKER.length));
    if (!key) throw new BusinessRuleError("upload not found");
    return `${STORAGE_MARKER}${key}`;
  });
}

/** `@file:<nama>` → `storage:<objectKey>` memakai peta hasil upload. */
export function replaceFileMarkers(data: unknown, keys: ReadonlyMap<string, string>): unknown {
  return mapStrings(data, (s) => {
    if (!s.startsWith(FILE_MARKER)) return s;
    const key = keys.get(s.slice(FILE_MARKER.length));
    if (!key) throw new BusinessRuleError(`no file uploaded for ${s.slice(FILE_MARKER.length)}`);
    return `${STORAGE_MARKER}${key}`;
  });
}

/** `storage:<objectKey>` → URL publik (dibaca admin dan storefront). */
export function resolveStorageMarkers(data: unknown, urlFor: (key: string) => string): unknown {
  return mapStrings(data, (s) =>
    s.startsWith(STORAGE_MARKER) ? urlFor(s.slice(STORAGE_MARKER.length)) : s,
  );
}

/**
 * Kebalikan `resolveStorageMarkers`: admin mengirim balik URL gambar lama saat menyimpan ulang,
 * jadi URL milik storage kita dikembalikan menjadi penanda `storage:` supaya data tersimpan
 * tidak bergantung pada domain/CDN.
 */
export function normalizeStorageUrls(data: unknown, urlPrefix: string): unknown {
  return mapStrings(data, (s) =>
    urlPrefix && s.startsWith(`${urlPrefix}pages/`)
      ? `${STORAGE_MARKER}${s.slice(urlPrefix.length)}`
      : s,
  );
}

// ---------------------------------------------------------------------------------------------
// Validasi bentuk `data` per kombinasi page + section (PageContentMap).

type Shape =
  | { kind: "string" }
  | { kind: "text"; min: number; max: number }
  | { kind: "number" }
  | { kind: "count" }
  | { kind: "status" }
  | { kind: "array"; of: Shape }
  | { kind: "object"; fields: Record<string, Shape> };

const str: Shape = { kind: "string" };
const num: Shape = { kind: "number" };
const text = (min: number, max: number): Shape => ({ kind: "text", min, max });
/** Angka yang diisi backend: client boleh mengirim 0. */
const count: Shape = { kind: "count" };
const obj = (fields: Record<string, Shape>): Shape => ({ kind: "object", fields });
const arr = (of: Shape): Shape => ({ kind: "array", of });

const HERO = obj({
  eyebrow: str,
  headline: str,
  image: obj({ url: str, alt: str }),
  ctaLabel: str,
  ctaHref: str,
});
const QNA = obj({
  items: arr(obj({ id: str, question: str, answer: str, category: str, updatedAt: str })),
});

const SHAPES: Record<string, Record<string, Shape>> = {
  home: {
    mainHero: HERO,
    bottomHero: HERO,
    craftmanship: obj({
      eyebrow: str,
      slides: arr(obj({ title: str, body: str, image: str })),
      intervalMs: num,
      ctaLabel: str,
      ctaHref: str,
    }),
    signatureCollection: obj({ title: str, image: obj({ url: str, alt: str }) }),
    designedForLife: obj({ productIds: arr(str) }),
  },
  faq: { items: QNA },
  care: { items: QNA },
  shipping: { items: QNA },
  returns: { items: QNA },
  assembly: {
    manuals: obj({
      manuals: arr(
        obj({
          id: str,
          fileUrl: str,
          fileName: str,
          fileSize: str,
          productSku: str,
          productName: str,
          updatedAt: str,
        }),
      ),
    }),
  },
  contract: {
    projects: obj({
      projects: arr(
        obj({ id: str, field: str, description: str, status: { kind: "status" }, updatedAt: str }),
      ),
    }),
  },
  catalogue: {
    file: obj({
      edition: text(1, 100),
      fileUrl: str,
      fileName: text(0, 255),
      sizeBytes: count,
      pageCount: count,
      updatedAt: str,
    }),
  },
};

function check(shape: Shape, value: unknown, path: string): string | null {
  switch (shape.kind) {
    case "string":
      return typeof value === "string" ? null : path;
    case "text":
      return typeof value === "string" &&
        value.trim().length >= shape.min &&
        value.length <= shape.max
        ? null
        : path;
    case "number":
      return typeof value === "number" && Number.isFinite(value) && value > 0 ? null : path;
    case "count":
      return typeof value === "number" && Number.isFinite(value) && value >= 0 ? null : path;
    case "status":
      return value === "draft" || value === "published" ? null : path;
    case "array": {
      if (!Array.isArray(value)) return path;
      for (const [index, item] of value.entries()) {
        const bad = check(shape.of, item, `${path}[${index}]`);
        if (bad) return bad;
      }
      return null;
    }
    case "object": {
      if (value === null || typeof value !== "object" || Array.isArray(value)) return path;
      const record = value as Record<string, unknown>;
      for (const [key, fieldShape] of Object.entries(shape.fields)) {
        const bad = check(fieldShape, record[key], path ? `${path}.${key}` : key);
        if (bad) return bad;
      }
      return null;
    }
  }
}

/** Memastikan `data` sesuai bentuk section; melempar 400 `invalid page data: <path>`. */
export function assertValidPageContent(page: string, section: string, data: unknown): void {
  assertKnownPageSection(page, section);
  const shape = SHAPES[page]?.[section];
  if (!shape) throw new BusinessRuleError("unknown page section");
  const bad = check(shape, data, "");
  if (bad !== null) throw new BusinessRuleError(`invalid page data: ${bad || "data"}`);
}

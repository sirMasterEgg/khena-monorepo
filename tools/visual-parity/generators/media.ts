import { api, asset, both, data, type FixtureSet, ISO, ok } from "./lib";

const AUDIT = { createdBy: "admin:adm-1", updatedBy: "admin:adm-1" };

interface FileSpec {
  id: string;
  name: string;
  type: "image" | "document";
  mimeType: string;
  extension: string;
  sizeBytes: number;
  file: string;
  createdAt: string;
  altText: string | null;
  path: string;
}

/** Berkas media di folder /produk (dipakai picker, color, products, collections juga). */
export const MEDIA_FILES: FileSpec[] = [
  {
    id: "med-1",
    name: "sofa-front.png",
    type: "image",
    mimeType: "image/png",
    extension: "png",
    sizeBytes: 245_760,
    file: "sofa-1.png",
    createdAt: ISO.c,
    altText: "Sofa tampak depan",
    path: "/produk",
  },
  {
    id: "med-2",
    name: "sofa-side.png",
    type: "image",
    mimeType: "image/png",
    extension: "png",
    sizeBytes: 1_258_291,
    file: "sofa-1.png",
    createdAt: ISO.b,
    altText: null,
    path: "/produk",
  },
  {
    id: "med-3",
    name: "katalog-2026.pdf",
    type: "document",
    mimeType: "application/pdf",
    extension: "pdf",
    sizeBytes: 3_145_728,
    file: "sofa-1.png",
    createdAt: ISO.a,
    altText: null,
    path: "/produk",
  },
];

export const MEDIA_FOLDERS = [
  { id: "fld-1", name: "Sofa", parentId: "fld-0", path: "/produk/sofa" },
  { id: "fld-2", name: "Kursi", parentId: "fld-0", path: "/produk/kursi" },
];

export function oldFile(f: FileSpec) {
  return {
    id: f.id,
    folderId: "fld-0",
    name: f.name,
    originalName: f.name,
    type: f.type,
    mimeType: f.mimeType,
    extension: f.extension,
    sizeBytes: f.sizeBytes,
    storageProvider: "s3",
    bucket: "khena-media",
    objectKey: `produk/${f.name}`,
    url: asset(f.file),
    width: f.type === "image" ? 1200 : null,
    height: f.type === "image" ? 800 : null,
    duration: null,
    thumbnailKey: null,
    altText: f.altText,
    metadata: null,
    status: "ready",
    createdAt: f.createdAt,
    updatedAt: f.createdAt,
  };
}

export function newFile(f: FileSpec) {
  return {
    id: f.id,
    folderId: "fld-0",
    name: f.name,
    originalName: f.name,
    type: f.type,
    mimeType: f.mimeType,
    extension: f.extension,
    sizeBytes: f.sizeBytes,
    width: f.type === "image" ? 1200 : null,
    height: f.type === "image" ? 800 : null,
    altText: f.altText,
    status: "ready",
    url: asset(f.file),
    path: f.path,
    createdAt: f.createdAt,
    updatedAt: f.createdAt,
    ...AUDIT,
  };
}

function oldFolder(f: (typeof MEDIA_FOLDERS)[number]) {
  return { ...f, createdAt: ISO.a, updatedAt: ISO.a };
}
function newFolder(f: (typeof MEDIA_FOLDERS)[number]) {
  return { ...f, createdAt: ISO.a, updatedAt: ISO.a, ...AUDIT };
}

function browse(set: FixtureSet, path: string, folders: typeof MEDIA_FOLDERS, files: FileSpec[]) {
  if (set === "old") {
    return data({
      path,
      folders: folders.map(oldFolder),
      files: files.map(oldFile),
    });
  }
  const segments = path.split("/").filter(Boolean);
  return {
    data: {
      path,
      breadcrumb: segments.map((name, i) => ({
        id: `fld-${i}`,
        name,
        path: `/${segments.slice(0, i + 1).join("/")}`,
      })),
      folders: folders.map(newFolder),
      files: files.map(newFile),
    },
    meta: { page: 1, limit: 100, total: files.length, totalPages: files.length === 0 ? 0 : 1 },
  };
}

export function generateMedia(): void {
  both("media-empty", (set) => ({
    [`GET ${api(set)}/media`]: ok(browse(set, "/", [], [])),
  }));

  both("media-folder", (set) => ({
    [`GET ${api(set)}/media/produk`]: ok(browse(set, "/produk", MEDIA_FOLDERS, MEDIA_FILES)),
    [`GET ${api(set)}/media`]: ok(browse(set, "/", [], [])),
  }));
}

import { describe, expect, it } from "bun:test";
import { PayloadTooLargeError, UnsupportedMediaTypeError } from "../shared/errors";
import {
  attachmentObjectKey,
  CV_MIME_TYPES,
  MESSAGE_ATTACHMENT_MIME_TYPES,
  PRIVATE_ATTACHMENT_MAX_BYTES,
  resolvePrivateFileType,
  safeFileName,
} from "./attachment";
import { isOpenForApplications, isUuid } from "./job";

const file = (name: string, size = 10) => ({ name, bytes: new Uint8Array(size) });
const pdf = { mime: "application/pdf", ext: "pdf" };
const png = { mime: "image/png", ext: "png" };

describe("resolvePrivateFileType", () => {
  it("menerima tipe yang diizinkan berdasarkan isi", () => {
    expect(resolvePrivateFileType(file("cv.pdf"), pdf, CV_MIME_TYPES)).toEqual(pdf);
  });

  it("CV menolak gambar, lampiran pesan menerimanya", () => {
    expect(() => resolvePrivateFileType(file("a.png"), png, CV_MIME_TYPES)).toThrow(
      UnsupportedMediaTypeError,
    );
    expect(resolvePrivateFileType(file("a.png"), png, MESSAGE_ATTACHMENT_MIME_TYPES)).toEqual(png);
  });

  it("menolak isi yang tidak dikenal walau namanya .pdf", () => {
    expect(() => resolvePrivateFileType(file("cv.pdf"), null, CV_MIME_TYPES)).toThrow(
      "unsupported file type",
    );
  });

  it("menolak file lebih dari 5 MB (413) dan menerima tepat 5 MB", () => {
    expect(() =>
      resolvePrivateFileType(file("cv.pdf", PRIVATE_ATTACHMENT_MAX_BYTES + 1), pdf, CV_MIME_TYPES),
    ).toThrow(PayloadTooLargeError);
    expect(
      resolvePrivateFileType(file("cv.pdf", PRIVATE_ATTACHMENT_MAX_BYTES), pdf, CV_MIME_TYPES),
    ).toEqual(pdf);
  });

  it(".doc lama (OLE2) diterima hanya bila nama berakhiran .doc", () => {
    const cfb = { mime: "application/x-cfb", ext: "cfb" };
    expect(resolvePrivateFileType(file("CV.DOC"), cfb, CV_MIME_TYPES)).toEqual({
      mime: "application/msword",
      ext: "doc",
    });
    expect(() => resolvePrivateFileType(file("data.xls"), cfb, CV_MIME_TYPES)).toThrow(
      UnsupportedMediaTypeError,
    );
  });
});

describe("safeFileName dan attachmentObjectKey", () => {
  it("membuang path dan karakter kontrol, memotong 255, dan punya fallback", () => {
    expect(safeFileName("C:\\docs\\cv saya.pdf")).toBe("cv saya.pdf");
    expect(safeFileName("../../etc/passwd")).toBe("passwd");
    expect(safeFileName("a\u0000b\nc.pdf")).toBe("abc.pdf");
    expect(safeFileName("x".repeat(400))).toHaveLength(255);
    expect(safeFileName("///")).toBe("file");
  });

  it("object key tidak memuat nama asli dari client", () => {
    expect(attachmentObjectKey("applicants", "abc", "pdf")).toBe("attachments/applicants/abc.pdf");
  });
});

describe("job", () => {
  it("hanya lowongan open yang bisa dilamar", () => {
    expect(isOpenForApplications({ status: "open" })).toBe(true);
    expect(isOpenForApplications({ status: "closed" })).toBe(false);
  });

  it("membedakan uuid dan slug", () => {
    expect(isUuid("0198f1c2-8a3b-7c4d-9e5f-0123456789ab")).toBe(true);
    expect(isUuid("barista-senior")).toBe(false);
  });
});

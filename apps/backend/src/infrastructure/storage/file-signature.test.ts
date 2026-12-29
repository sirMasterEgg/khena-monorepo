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

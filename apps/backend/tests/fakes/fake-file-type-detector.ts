import type { FileTypeDetector } from "../../src/application/ports/file-type-detector.port";

/**
 * Mengenali tipe dari "magic" sederhana yang dipasang test: byte pertama menentukan tipe.
 * 0xFF → jpeg, 0x89 → png, 0x52 → webp, 0x25 → pdf, lainnya → tidak dikenal.
 */
export class FakeFileTypeDetector implements FileTypeDetector {
  async detect(bytes: Uint8Array) {
    switch (bytes[0]) {
      case 0xff:
        return { mime: "image/jpeg", ext: "jpg" };
      case 0x89:
        return { mime: "image/png", ext: "png" };
      case 0x52:
        return { mime: "image/webp", ext: "webp" };
      case 0x25:
        return { mime: "application/pdf", ext: "pdf" };
      default:
        return null;
    }
  }
}

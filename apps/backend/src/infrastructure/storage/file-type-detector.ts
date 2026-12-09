import { fileTypeFromBuffer } from "file-type";
import type { FileTypeDetector } from "../../application/ports/file-type-detector.port";

export class MagicBytesFileTypeDetector implements FileTypeDetector {
  async detect(bytes: Uint8Array): Promise<{ mime: string; ext: string } | null> {
    const result = await fileTypeFromBuffer(bytes);
    return result ? { mime: result.mime, ext: result.ext } : null;
  }
}

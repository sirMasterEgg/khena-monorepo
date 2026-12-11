import { PDFDocument } from "pdf-lib";
import type { PdfInspector } from "../../application/ports/pdf-inspector.port";
import { BusinessRuleError } from "../../domain/shared/errors";

export class PdfLibInspector implements PdfInspector {
  async pageCount(bytes: Uint8Array): Promise<number> {
    try {
      // PDF terenkripsi (mis. hanya dilarang cetak) tetap bisa dihitung halamannya.
      const document = await PDFDocument.load(bytes, {
        ignoreEncryption: true,
        updateMetadata: false,
      });
      return document.getPageCount();
    } catch {
      throw new BusinessRuleError("invalid pdf file");
    }
  }
}

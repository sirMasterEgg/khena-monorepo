import type { PdfCoverRenderer } from "../../application/ports/pdf-cover-renderer.port";

const MAX_WIDTH = 800;
const MAX_HEIGHT = 1200;

/** Render di browser admin dengan pdf.js, supaya backend tidak butuh paket canvas native. */
export class PdfjsCoverRenderer implements PdfCoverRenderer {
  async firstPage(file: File): Promise<File> {
    // Dimuat saat dibutuhkan saja: pdf.js besar dan hanya dipakai editor katalog.
    const [pdfjs, worker] = await Promise.all([
      import("pdfjs-dist/legacy/build/pdf.mjs"),
      import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
    ]);
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    try {
      const document_ = await task.promise;
      const page = await document_.getPage(1);
      const natural = page.getViewport({ scale: 1 });
      const scale = Math.min(MAX_WIDTH / natural.width, MAX_HEIGHT / natural.height);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      await page.render({ canvas, viewport }).promise;
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => (result ? resolve(result) : reject(new Error("canvas is empty"))),
          "image/jpeg",
          0.85,
        );
      });
      return new File([blob], "catalogue-cover.jpg", { type: "image/jpeg" });
    } finally {
      await task.destroy();
    }
  }
}

import { canvasOf, PAGE_SIDE, type Picture, toPage } from "./pictures";
import { MAX_PAGES } from "./rules";

export class PdfError extends Error {
  constructor(readonly code: "unreadable" | "locked_pdf" | "too_many_pages") {
    super(code);
  }
}

/**
 * Turns a PDF into pages, one at a time, in the browser: a course is then read,
 * kept and projected the same way whatever it came from.
 */
export async function pdfToPages(
  file: Blob,
  onPage: (picture: Picture, position: number, total: number) => Promise<void>,
  signal: AbortSignal
) {
  // Only loaded by those who add a PDF. The "legacy" build runs on older phones.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    // Nothing from the file is ever run as code.
    isEvalSupported: false,
    enableXfa: false,
  });
  try {
    const document = await task.promise.catch((error: unknown) => {
      const name = error instanceof Error ? error.name : "";
      throw new PdfError(name === "PasswordException" ? "locked_pdf" : "unreadable");
    });
    if (document.numPages > MAX_PAGES) throw new PdfError("too_many_pages");
    for (let position = 1; position <= document.numPages; position++) {
      signal.throwIfAborted();
      const page = await document.getPage(position);
      const natural = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: PAGE_SIDE / Math.max(natural.width, natural.height),
      });
      const { canvas, context } = canvasOf(
        Math.max(1, Math.round(viewport.width)),
        Math.max(1, Math.round(viewport.height))
      );
      await page.render({ canvasContext: context, viewport }).promise;
      const picture = await toPage(canvas);
      page.cleanup();
      // Gives the memory back at once: a phone has little.
      canvas.width = 0;
      await onPage(picture, position, document.numPages);
    }
  } finally {
    await task.destroy();
  }
}

import { PDFDocument, PrintScaling } from 'pdf-lib';

/** Preserve the rendered clipping at full page width, without reflow or JPEG loss. */
export async function createClipPdf(png: string | Uint8Array, title: string): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const image = await document.embedPng(png);
  const pageWidth = 595.28; // A4 width; height follows the clipping rather than shrinking a tall story.
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  const contentHeight = image.height * contentWidth / image.width;
  if (!Number.isFinite(contentHeight) || contentHeight > 14376) {
    throw new Error('This clipping is too long for one PDF page. Export a smaller crop.');
  }
  const page = document.addPage([pageWidth, contentHeight + margin * 2]);
  page.drawImage(image, { x: margin, y: margin, width: contentWidth, height: contentHeight });
  document.setTitle(title);
  document.setCreator('Sunrise News Clip Studio');
  document.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None);
  return document.save();
}

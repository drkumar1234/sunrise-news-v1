require('./helpers/register-server-ts.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PDFDocument, PDFName } = require('pdf-lib');
const UPNG = require('@pdf-lib/upng').default;
const { createClipPdf } = require('../src/lib/clip-pdf.ts');
const { clipPixelRatio } = require('../src/lib/clip-quality.ts');
function png(width, height) {
  const pixels = new Uint8Array(width * height * 4).fill(255);
  return new Uint8Array(UPNG.encode([pixels.buffer], width, height, 0));
}
test('PDF keeps portrait and landscape clips at full page width with original pixel dimensions', async () => {
  for (const [width, height] of [[4, 7], [7, 4]]) {
    const document = await PDFDocument.load(await createClipPdf(png(width, height), 'తెలుగు వార్తలు'));
    assert.equal(document.getPageCount(), 1);
    assert.equal(document.getTitle(), 'తెలుగు వార్తలు');
    const page = document.getPage(0);
    assert.equal(page.getWidth(), 595.28);
    assert.ok(Math.abs(page.getHeight() - (571.28 * height / width + 24)) < 0.001);
    const images = page.node.Resources().lookup(PDFName.of('XObject'));
    const image = document.context.lookup(images.get(images.keys()[0]));
    assert.equal(image.dict.lookup(PDFName.of('Width')).asNumber(), width);
    assert.equal(image.dict.lookup(PDFName.of('Height')).asNumber(), height);
  }
  await assert.rejects(createClipPdf(png(1, 30), 'too long'), /too long/);
});
test('clip capture targets readable A4 resolution and respects canvas memory and dimension limits', () => {
  const ratio = clipPixelRatio(768, 1000);
  assert.ok(768 * ratio >= 2480);
  for (const [w, h] of [[768, 1000], [900, 20000], [4000, 12000]]) {
    const scale = clipPixelRatio(w, h);
    assert.ok(w * h * scale * scale <= 24000001);
    assert.ok(Math.max(w, h) * scale <= 16000.01);
  }
  assert.throws(() => clipPixelRatio(0, 100));
});

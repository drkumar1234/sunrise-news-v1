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
    assert.ok(w * h * scale * scale <= 64000001);
    assert.ok(Math.max(w, h) * scale <= 16000.01);
  }
  assert.throws(() => clipPixelRatio(0, 100));
});

test('300-DPI PNG metadata retains the original pixel data', () => {
  const {pngAt300Dpi}=require('../src/lib/clip-quality.ts');
  const original=png(4,7), output=pngAt300Dpi(original);
  const view=new DataView(output.buffer,output.byteOffset,output.byteLength);
  assert.equal(view.getUint32(41),11811);assert.equal(view.getUint32(45),11811);assert.equal(output[49],1);
  assert.deepEqual(UPNG.toRGBA8(UPNG.decode(output.buffer))[0],UPNG.toRGBA8(UPNG.decode(original.buffer))[0]);
  assert.deepEqual(pngAt300Dpi(output),output);
});
test('readable PDF markup uses story text without site chrome, private fields or executable markup', () => {
  const {readableStoryHtml}=require('../src/lib/readable-story-pdf.ts');
  const html=readableStoryHtml({headline:'తెలుగు వార్తలు <script>bad()</script>',summary:'సారాంశం',body:'## విషయం\nపూర్తి వార్త **స్పష్టంగా**',authorName:'Reporter',date:'1 December',image:'javascript:alert(1)',lang:'te',article:{internalNotes:'DO NOT PUBLISH'}},['https://example.test/style.css'],'https://example.test');
  assert.ok(html.includes('పూర్తి వార్త'));assert.ok(html.includes('font-size:19px'));assert.ok(html.includes('<strong'));
  assert.ok(!html.includes('<script>'));assert.ok(!html.includes('javascript:'));assert.ok(!html.includes('DO NOT PUBLISH'));
  assert.ok(!html.includes('<aside'));assert.ok(!html.includes('reader-tools'));assert.ok(html.includes('Save as PDF / Print'));
});


test('mobile image exports fit a 16-megapixel canvas without lowering short-story UHD output', () => {
  const ratio=clipPixelRatio(768,2800,3840,100,16000000);
  assert.ok(768*2800*ratio*ratio<=16000001);
  assert.equal(clipPixelRatio(768,700,3840,100,16000000)*768,3840);
  assert.throws(()=>clipPixelRatio(768,700,3840,100,0));
});

test('clip font embedding fetches only selected local fonts and reuses downloads', async () => {
  const {clipFontCss}=require('../src/lib/clip-fonts.ts');
  const originalFetch=global.fetch, originalReader=global.FileReader, requests=[];
  global.fetch=async url=>{requests.push(url);return new Response(new Uint8Array([0,1,2]));};
  global.FileReader=class {readAsDataURL(){this.result='data:font/ttf;base64,AAEC';queueMicrotask(()=>this.onload());}};
  try {
    const [first,second]=await Promise.all([clipFontCss(['Story Noto Serif Telugu']),clipFontCss(['Story Noto Serif Telugu'])]);
    assert.equal(first,second);assert.equal(requests.length,2);
    assert.deepEqual(requests.sort(),['/fonts/story/noto-sans.ttf','/fonts/story/noto-serif.ttf']);
    assert.ok(first.includes('data:font/ttf;base64,AAEC'));
    assert.ok(!first.includes('googleapis'));
  } finally {global.fetch=originalFetch;global.FileReader=originalReader;}
});

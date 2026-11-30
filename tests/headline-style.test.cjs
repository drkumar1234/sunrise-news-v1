require('./helpers/register-server-ts.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { DEFAULT_HEADLINE_STYLE, TELUGU_FONTS, validHeadlineStyle, headlineCSS } = require('../src/lib/headline-style.ts');
test('all offered Telugu fonts produce saved headline styles', () => {
  for (const fontFamily of TELUGU_FONTS) {
    const style = { ...DEFAULT_HEADLINE_STYLE, fontFamily, fontSize: 64, color: '#990000', bold: false, italic: true };
    assert.ok(validHeadlineStyle(JSON.parse(JSON.stringify(style))));
    const css = headlineCSS(style);
    assert.equal(css.color, '#990000'); assert.equal(css.fontWeight, 400); assert.equal(css.fontStyle, 'italic');
    assert.ok(css.fontFamily.includes(fontFamily)); assert.ok(css.fontSize.includes('64px'));
  }
});
test('legacy stories retain existing typography and invalid styles cannot inject CSS', () => {
  assert.equal(headlineCSS(), undefined);
  for (const patch of [{ fontFamily: 'untrusted' }, { fontSize: 0 }, { fontSize: 97 }, { fontSize: '48' }, { color: 'url(https://example.com)' }, { bold: 'yes' }, { italic: null }, { background: 'red' }]) {
    assert.equal(validHeadlineStyle({ ...DEFAULT_HEADLINE_STYLE, ...patch }), false);
    assert.equal(headlineCSS({ ...DEFAULT_HEADLINE_STYLE, ...patch }), undefined);
  }
});

test('new effects and highlight settings validate safely while older saved styles remain valid', () => {
  const { headlineHighlightCSS } = require('../src/lib/headline-style.ts');
  const style = { ...DEFAULT_HEADLINE_STYLE, underline: true, strike: true, highlightColor: '#ffff00', effect: 'shadow', letterSpacing: 1 };
  assert.ok(validHeadlineStyle(style));
  assert.equal(headlineCSS(style).textDecorationLine, 'underline line-through');
  assert.equal(headlineCSS(style).letterSpacing, '1px');
  assert.ok(headlineCSS(style).textShadow);
  assert.equal(headlineHighlightCSS(style).backgroundColor, '#ffff00');
  assert.equal(headlineHighlightCSS({ ...style, highlightColor: 'transparent' }), undefined);
  assert.ok(headlineCSS({ ...style, effect: 'outline' }).WebkitTextStroke);
  assert.ok(headlineCSS({ ...style, effect: 'glow' }).textShadow);
  for (const patch of [{ underline: 'true' }, { strike: 1 }, { highlightColor: 'url(evil)' }, { effect: 'invalid' }, { letterSpacing: NaN }, { letterSpacing: 6 }]) assert.equal(validHeadlineStyle({ ...style, ...patch }), false);
  assert.ok(validHeadlineStyle({ ...DEFAULT_HEADLINE_STYLE }));
});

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

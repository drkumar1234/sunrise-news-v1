import type { CSSProperties } from 'react';
export const TELUGU_FONTS = ['Noto Sans Telugu', 'Noto Serif Telugu', 'Ramabhadra', 'Mandali', 'NTR', 'Tiro Telugu'] as const;
export interface HeadlineStyle {
  fontFamily: typeof TELUGU_FONTS[number]; fontSize: number; color: string; bold: boolean; italic: boolean;
}
export const DEFAULT_HEADLINE_STYLE: HeadlineStyle = { fontFamily: 'Noto Sans Telugu', fontSize: 48, color: '#020617', bold: true, italic: false };
export function validHeadlineStyle(value: unknown): value is HeadlineStyle {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as HeadlineStyle;
  return Object.keys(v).every(key => ['fontFamily', 'fontSize', 'color', 'bold', 'italic'].includes(key)) && TELUGU_FONTS.includes(v.fontFamily) && Number.isInteger(v.fontSize) && v.fontSize >= 18 && v.fontSize <= 96 && typeof v.color === 'string' && /^#[0-9a-f]{6}$/i.test(v.color) && typeof v.bold === 'boolean' && typeof v.italic === 'boolean';
}
export function headlineCSS(value?: HeadlineStyle): CSSProperties | undefined {
  if (!validHeadlineStyle(value)) return undefined;
  return { fontFamily: "'" + value.fontFamily + "', 'Noto Sans Telugu', sans-serif", fontSize: 'clamp(18px, 7vw, ' + value.fontSize + 'px)', color: value.color, fontWeight: value.bold ? 800 : 400, fontStyle: value.italic ? 'italic' : 'normal', overflowWrap: 'anywhere' };
}

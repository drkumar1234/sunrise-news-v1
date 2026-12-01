import { SUPPLIED_TELUGU_FONTS } from './supplied-telugu-fonts';
import type { CSSProperties } from 'react';
export const TELUGU_FONTS = ['Noto Sans Telugu', 'Noto Serif Telugu', 'Ramabhadra', 'Mandali', 'NTR', 'Tiro Telugu', ...SUPPLIED_TELUGU_FONTS.map(font => font.name)] as const;
export interface HeadlineStyle {
  fontFamily: typeof TELUGU_FONTS[number]; fontSize: number; color: string; bold: boolean; italic: boolean;
  underline?: boolean; strike?: boolean; highlightColor?: string; effect?: 'none' | 'shadow' | 'outline' | 'glow'; letterSpacing?: number;
}
export const DEFAULT_HEADLINE_STYLE: HeadlineStyle = { fontFamily: 'Noto Sans Telugu', fontSize: 48, color: '#020617', bold: true, italic: false };
export function validHeadlineStyle(value: unknown): value is HeadlineStyle {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as HeadlineStyle;
  return Object.keys(v).every(key => ['fontFamily', 'fontSize', 'color', 'bold', 'italic', 'underline', 'strike', 'highlightColor', 'effect', 'letterSpacing'].includes(key)) && TELUGU_FONTS.includes(v.fontFamily) && Number.isInteger(v.fontSize) && v.fontSize >= 18 && v.fontSize <= 96 && typeof v.color === 'string' && /^#[0-9a-f]{6}$/i.test(v.color) && typeof v.bold === 'boolean' && typeof v.italic === 'boolean' &&
    (v.underline === undefined || typeof v.underline === 'boolean') && (v.strike === undefined || typeof v.strike === 'boolean') &&
    (v.highlightColor === undefined || v.highlightColor === 'transparent' || /^#[0-9a-f]{6}$/i.test(v.highlightColor)) &&
    (v.effect === undefined || ['none', 'shadow', 'outline', 'glow'].includes(v.effect)) &&
    (v.letterSpacing === undefined || (typeof v.letterSpacing === 'number' && Number.isFinite(v.letterSpacing) && v.letterSpacing >= -1 && v.letterSpacing <= 5));
}
export function headlineCSS(value?: HeadlineStyle): CSSProperties | undefined {
  if (!validHeadlineStyle(value)) return undefined;
  return { fontFamily: "'" + (SUPPLIED_TELUGU_FONTS.find(font => font.name === value.fontFamily)?.family || value.fontFamily) + "', 'Noto Sans Telugu', sans-serif", fontSize: 'clamp(18px, 7vw, ' + value.fontSize + 'px)', color: value.color, fontWeight: value.bold ? 800 : 400, fontStyle: value.italic ? 'italic' : 'normal', overflowWrap: 'anywhere',
    textDecorationLine: [value.underline ? 'underline' : '', value.strike ? 'line-through' : ''].filter(Boolean).join(' ') || 'none',
    textUnderlineOffset: '0.12em', letterSpacing: value.letterSpacing === undefined ? undefined : value.letterSpacing + 'px',
    textShadow: value.effect === 'shadow' ? '2px 2px 3px rgba(0,0,0,0.3)' : value.effect === 'glow' ? '0 0 6px currentColor' : undefined,
    WebkitTextStroke: value.effect === 'outline' ? '0.7px currentColor' : undefined };
}

export function headlineHighlightCSS(value?: HeadlineStyle): CSSProperties | undefined {
  if (!validHeadlineStyle(value) || !value.highlightColor || value.highlightColor === 'transparent') return undefined;
  return { backgroundColor: value.highlightColor, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' };
}

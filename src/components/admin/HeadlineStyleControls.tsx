'use client';
import { DEFAULT_HEADLINE_STYLE, TELUGU_FONTS, headlineCSS, headlineHighlightCSS, type HeadlineStyle } from '@/lib/headline-style';
import { Bold, Italic, Underline, Strikethrough, Highlighter, Eraser, Type, ChevronUp, ChevronDown } from 'lucide-react';
export function HeadlineStyleControls({ value, onChange, headline }: { value: HeadlineStyle; onChange: (value: HeadlineStyle) => void; headline: string }) {
  const buttonClass = (active = false) => 'h-8 min-w-8 px-2 inline-flex items-center justify-center rounded border border-transparent hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 ' + (active ? 'bg-blue-100 text-blue-800 border-blue-200' : 'text-slate-700');
  const update = (patch: Partial<HeadlineStyle>) => onChange({ ...value, ...patch });
  return <div className="mt-3 rounded-lg border border-slate-200 bg-white overflow-hidden">
    <div role="group" aria-label="Telugu headline formatting" className="p-2 bg-slate-50 border-b border-slate-200">
      <div className="flex flex-wrap items-center gap-1">
        <select aria-label="Free Telugu font" title="Font" className="h-8 w-44 max-w-full border border-slate-300 rounded bg-white px-2 text-sm" value={value.fontFamily} onChange={e => update({ fontFamily: e.target.value as HeadlineStyle['fontFamily'] })}>{TELUGU_FONTS.map(font => <option key={font}>{font}</option>)}</select>
        <input aria-label="Font size in pixels" title="Font size (18–96 px)" type="number" min={18} max={96} className="h-8 w-16 border border-slate-300 rounded bg-white px-2 text-sm" value={value.fontSize} onChange={e => { const size = Number(e.target.value); if (Number.isInteger(size) && size >= 18 && size <= 96) update({ fontSize: size }); }} />
        <button type="button" title="Increase font size" aria-label="Increase font size" disabled={value.fontSize >= 96} onClick={() => update({ fontSize: Math.min(96, value.fontSize + 2) })} className={buttonClass() + ' disabled:opacity-40'}><Type size={19}/><ChevronUp size={10}/></button>
        <button type="button" title="Decrease font size" aria-label="Decrease font size" disabled={value.fontSize <= 18} onClick={() => update({ fontSize: Math.max(18, value.fontSize - 2) })} className={buttonClass() + ' disabled:opacity-40'}><Type size={14}/><ChevronDown size={10}/></button>
        <button type="button" title="Clear formatting" aria-label="Clear headline formatting" onClick={() => onChange({ ...DEFAULT_HEADLINE_STYLE })} className={buttonClass()}><Eraser size={17}/></button>
      </div>
      <div className="flex flex-wrap items-center gap-1 mt-2">
        <button type="button" title="Bold" aria-label="Bold" aria-pressed={value.bold} onClick={() => update({ bold: !value.bold })} className={buttonClass(value.bold)}><Bold size={17}/></button>
        <button type="button" title="Italic" aria-label="Italic" aria-pressed={value.italic} onClick={() => update({ italic: !value.italic })} className={buttonClass(value.italic)}><Italic size={17}/></button>
        <button type="button" title="Underline" aria-label="Underline" aria-pressed={!!value.underline} onClick={() => update({ underline: !value.underline })} className={buttonClass(value.underline)}><Underline size={17}/></button>
        <button type="button" title="Strikethrough" aria-label="Strikethrough" aria-pressed={!!value.strike} onClick={() => update({ strike: !value.strike })} className={buttonClass(value.strike)}><Strikethrough size={17}/></button>
        <label className="flex items-center gap-1 border-l border-slate-300 pl-2 ml-1 text-xs"><span className="font-bold text-lg" style={{ borderBottom: '3px solid ' + value.color }}>A</span><input aria-label="Font colour" title="Font colour" type="color" className="w-7 h-7 cursor-pointer" value={value.color} onChange={e => update({ color: e.target.value })}/></label>
        <label className="flex items-center gap-1 text-xs"><Highlighter size={18}/><input aria-label="Text highlight colour" title="Text highlight colour" type="color" className="w-7 h-7 cursor-pointer" value={value.highlightColor && value.highlightColor !== 'transparent' ? value.highlightColor : '#ffff00'} onChange={e => update({ highlightColor: e.target.value })}/></label>
        <button type="button" title="Remove highlight" aria-label="Remove highlight" onClick={() => update({ highlightColor: 'transparent' })} className={buttonClass()}>×</button>
        <select aria-label="Text effects" title="Text effects" className="h-8 border border-slate-300 rounded bg-white px-1 text-xs" value={value.effect || 'none'} onChange={e => update({ effect: e.target.value as HeadlineStyle['effect'] })}><option value="none">Text effects: None</option><option value="shadow">Shadow</option><option value="outline">Outline</option><option value="glow">Glow</option></select>
        <select aria-label="Typography letter spacing" title="Typography: letter spacing" className="h-8 border border-slate-300 rounded bg-white px-1 text-xs" value={value.letterSpacing ?? 0} onChange={e => update({ letterSpacing: Number(e.target.value) })}>{[-1,0,0.5,1,2,3,4,5].map(space => <option key={space} value={space}>Spacing: {space} px</option>)}</select>
      </div>
      <p className="text-center text-[11px] text-slate-500 mt-2">Font</p>
    </div>
    <div className="p-3"><p className="text-xs text-slate-500 mb-2">Headline preview · Applies to the whole Telugu headline and is saved with this story.</p><div lang="te" className="leading-relaxed" style={headlineCSS(value)}><span style={headlineHighlightCSS(value)}>{headline || 'తెలుగు వార్తా శీర్షిక'}</span></div></div>
  </div>;
}

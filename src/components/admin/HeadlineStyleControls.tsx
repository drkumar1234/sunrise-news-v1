'use client';
import { DEFAULT_HEADLINE_STYLE, TELUGU_FONTS, headlineCSS, type HeadlineStyle } from '@/lib/headline-style';
export function HeadlineStyleControls({ value, onChange, headline }: { value: HeadlineStyle; onChange: (value: HeadlineStyle) => void; headline: string }) {
  return <fieldset className="mt-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
    <legend className="text-xs font-bold text-slate-700 px-1">Telugu headline appearance</legend>
    <div className="flex flex-wrap items-end gap-3">
      <label className="text-xs font-semibold">Font<select className="block mt-1 border rounded p-2 bg-white" value={value.fontFamily} onChange={e => onChange({ ...value, fontFamily: e.target.value as HeadlineStyle['fontFamily'] })}>{TELUGU_FONTS.map(font => <option key={font}>{font}</option>)}</select></label>
      <label className="text-xs font-semibold">Size (px)<select className="block mt-1 border rounded p-2 bg-white" value={value.fontSize} onChange={e => onChange({ ...value, fontSize: Number(e.target.value) })}>{Array.from(new Set([18,24,28,32,36,40,48,56,64,72,80,96,value.fontSize])).sort((a,b)=>a-b).map(size => <option key={size} value={size}>{size}</option>)}</select></label>
      <label className="text-xs font-semibold">Colour<input className="block mt-1 h-9 w-12" type="color" value={value.color} onChange={e => onChange({ ...value, color: e.target.value })} /></label>
      <button type="button" aria-label="Bold Telugu headline" aria-pressed={value.bold} onClick={() => onChange({ ...value, bold: !value.bold })} className={value.bold ? 'p-2 border rounded bg-slate-800 text-white font-bold' : 'p-2 border rounded bg-white font-bold'}>B</button>
      <button type="button" aria-label="Italic Telugu headline" aria-pressed={value.italic} onClick={() => onChange({ ...value, italic: !value.italic })} className={value.italic ? 'p-2 border rounded bg-slate-800 text-white italic' : 'p-2 border rounded bg-white italic'}>I</button>
      <button type="button" onClick={() => onChange({ ...DEFAULT_HEADLINE_STYLE })} className="p-2 border rounded bg-white text-xs">Reset</button>
    </div>
    <p className="text-xs text-slate-500 mt-3">Saved with this story for the Telugu article and news clip. Custom Anu fonts require a Unicode webfont with website-use permission. Adobe Fonts require an Adobe web project embed code.</p>
    <p className="text-xs font-semibold text-slate-500 mt-3">Headline preview</p>
    <div lang="te" className="mt-2 p-3 bg-white rounded leading-relaxed" style={headlineCSS(value)}>{headline || 'తెలుగు వార్తా శీర్షిక'}</div>
  </fieldset>;
}

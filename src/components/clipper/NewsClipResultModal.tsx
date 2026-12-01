'use client';

import React, { useEffect, useState } from 'react';
import { Download, MessageCircle, Copy, Check, Share2, RotateCcw, X } from 'lucide-react';
import { Language } from '@/types';
import { openReadableStoryPdf, type ReadableStory } from '@/lib/readable-story-pdf';
import { getSiteUrl } from '@/lib/site-url';

export interface ClipData { headline: string; summary: string; url?: string; lang: Language }
interface NewsClipResultModalProps {
  isOpen: boolean; onClose: () => void; onRecrop: () => void; clipData: ClipData; imageDataUrl: string; readableStory: ReadableStory;
}

export const NewsClipResultModal: React.FC<NewsClipResultModalProps> = ({ isOpen, onClose, onRecrop, clipData, imageDataUrl, readableStory }) => {
  const [copied, setCopied] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [dimensions, setDimensions] = useState('');
  const [zoom,setZoom] = useState(100);
  const [error, setError] = useState('');
  const isTelugu = clipData.lang === 'te';
  useEffect(() => { setCopied(false); setError(''); }, [imageDataUrl]);
  if (!isOpen) return null;
  const imageBlob = async () => (await fetch(imageDataUrl)).blob();
  const filename = `SunriseNews_Clip_${clipData.headline.replace(/[^a-zA-Z0-9\u0C00-\u0C7F]+/g, '-').slice(0, 45) || 'story'}.png`;
  const downloadPdf = async () => {
    if (pdfBusy) return;
    setPdfBusy(true); setError('');
    try {
      const { createClipPdf } = await import('@/lib/clip-pdf');
      const bytes = await createClipPdf(imageDataUrl, clipData.headline);
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }));
      const link = document.createElement('a'); link.href = url; link.download = filename.replace(/\.png$/, '.pdf');
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch { setError(isTelugu ? 'PDF తయారు కాలేదు. చిన్న క్రాప్‌తో మళ్ళీ ప్రయత్నించండి.' : 'Could not create the PDF. Try a smaller crop.'); }
    finally { setPdfBusy(false); }
  };
  const whatsApp = () => {
    const text = encodeURIComponent(`📰 ${clipData.headline}\n\n${clipData.summary}\n\n${clipData.url || getSiteUrl()}`);
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank', 'noopener,noreferrer');
  };
  const copyImage = async () => {
    setError('');
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': imageBlob() })]);
      setCopied(true);
    } catch { setError(isTelugu ? 'కాపీ చేయడం సాధ్యం కాలేదు. క్లిప్ డౌన్‌లోడ్ చేసుకోండి.' : 'Image copying is unavailable. Download the clip instead.'); }
  };
  const shareImage = async () => {
    setError('');
    try {
      const file = new File([await imageBlob()], filename, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ title: clipData.headline, files: [file] });
      else setError(isTelugu ? 'క్లిప్ డౌన్‌లోడ్ చేసి మీ యాప్‌లో షేర్ చేయండి.' : 'Download the clip, then attach it in your preferred app.');
    } catch (cause) {
      if (!(cause instanceof Error && cause.name === 'AbortError')) setError(isTelugu ? 'షేర్ చేయడం సాధ్యం కాలేదు. క్లిప్ డౌన్‌లోడ్ చేసుకోండి.' : 'Sharing is unavailable. Download the clip instead.');
    }
  };
  return <div role="dialog" aria-modal="true" aria-label="News clip ready" className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-3 md:p-6">
    <div className="bg-white rounded-xl max-w-4xl w-full shadow-2xl flex flex-col max-h-[94dvh] overflow-hidden">
      <div className="bg-brand-navy text-white p-4 flex items-center justify-between gap-3 shrink-0">
        <h3 className="font-bold">{isTelugu ? 'న్యూస్ క్లిప్ సిద్ధమైంది' : 'News Clip Ready'}</h3>
        <div className="flex gap-3 items-center">
          <button type="button" onClick={onRecrop} className="flex gap-2 items-center text-sm bg-slate-700 px-3 py-2 rounded"><RotateCcw className="w-4 h-4" />{isTelugu ? 'మళ్ళీ క్రాప్ చేయండి' : 'Adjust Crop'}</button>
          <button type="button" onClick={onClose} aria-label="Close clip result" className="p-2"><X className="w-5 h-5" /></button>
        </div>
      </div>
      <label className="px-4 py-2 text-sm border-b">Preview zoom <select aria-label="Preview zoom" value={zoom} onChange={event=>setZoom(Number(event.target.value))}>{[100,150,200,300,400].map(value=><option key={value} value={value}>{value}%</option>)}</select></label>
      <div className="min-h-0 flex-1 overflow-auto p-4 bg-slate-800">
        <img src={imageDataUrl} alt={isTelugu ? 'మీరు ఎంచుకున్న వార్తా క్లిప్' : 'Your cropped news clip'} onLoad={event=>setDimensions(event.currentTarget.naturalWidth+' × '+event.currentTarget.naturalHeight+' px · 300 DPI')} style={{width:zoom+'%',maxWidth:zoom===100?'672px':'none'}} className="block h-auto mx-auto bg-white" data-testid="generated-news-clip" />
      </div>
      <div className="p-4 shrink-0 border-t border-slate-200">
        {error && <p role="alert" className="text-red-700 text-sm mb-3">{error}</p>}
        <p className="text-xs text-slate-600 text-center mb-3">Sharp PDF keeps selectable text sharp when zoomed and prints the full story without ads. PNG / Image PDF preserve your crop. Photos have finite resolution.</p>
        <p className="text-xs text-center text-slate-600 mb-3" role="status">{dimensions}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" onClick={()=>{setError('');openReadableStoryPdf(readableStory).catch(()=>setError('Allow the PDF preview window and try again.'));}} className="px-4 py-2.5 bg-brand-navy text-white rounded-lg font-bold">PDF (sharp text)</button>
          <a href={imageDataUrl} download={filename} className="px-4 py-2.5 bg-[#990000] text-white rounded-lg font-bold flex items-center gap-2"><Download className="w-4 h-4" />{isTelugu ? 'క్లిప్ డౌన్‌లోడ్ (PNG)' : 'Download Clip (PNG)'}</a>
          <button type="button" onClick={downloadPdf} disabled={pdfBusy} className="px-4 py-2.5 bg-brand-navy text-white rounded-lg font-bold flex items-center gap-2 disabled:opacity-60"><Download className="w-4 h-4" />{pdfBusy ? (isTelugu ? 'PDF తయారు అవుతోంది…' : 'Preparing PDF…') : (isTelugu ? 'Image PDF (crop)' : 'Image PDF (crop)')}</button>
          <button type="button" onClick={copyImage} className="px-4 py-2.5 bg-slate-100 rounded-lg font-semibold flex items-center gap-2">{copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}{copied ? (isTelugu ? 'కాపీ అయింది!' : 'Copied!') : (isTelugu ? 'ఇమేజ్ కాపీ' : 'Copy Image')}</button>
          <button type="button" onClick={shareImage} className="px-4 py-2.5 bg-slate-100 rounded-lg font-semibold flex items-center gap-2"><Share2 className="w-4 h-4" />{isTelugu ? 'క్లిప్ షేర్' : 'Share Image'}</button>
          <button type="button" onClick={whatsApp} className="px-4 py-2.5 bg-emerald-700 text-white rounded-lg font-semibold flex items-center gap-2"><MessageCircle className="w-4 h-4" />{isTelugu ? 'వాట్సాప్ లింక్' : 'WhatsApp Link'}</button>
        </div>
      </div>
    </div>
  </div>;
};

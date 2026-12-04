'use client';

import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { headlineCSS, headlineHighlightCSS } from '@/lib/headline-style';
import { StoryBodyText } from '@/components/article/StoryBodyText';
import { STORY_FONTS, storyTextStyle } from '@/lib/story-typography';
import { clipPixelRatio, pngAt300Dpi } from '@/lib/clip-quality';
import { clipFontCss } from '@/lib/clip-fonts';
import { openReadableStoryPdf, type ReadableStory } from '@/lib/readable-story-pdf';
import { safeUrl } from '@/lib/content-safety';
import { getSiteUrl } from '@/lib/site-url';
import { Article, Language } from '@/types';
import { DashedClipIcon } from './DashedClipIcon';
import { NewsClipResultModal, ClipData } from './NewsClipResultModal';

interface NewsClipperModalProps {
  isOpen: boolean; onClose: () => void; article?: Article; headline?: string;
  summary?: string; body?: string; featuredImage?: string; imageCaption?: string;
  categoryName?: string; authorName?: string; location?: string; publishedAt?: string; lang?: Language;
}

export const NewsClipperModal: React.FC<NewsClipperModalProps> = ({
  isOpen, onClose, article, headline: propHeadline, summary: propSummary, body: propBody,
  featuredImage: propImage, imageCaption: propCaption, categoryName: propCat,
  authorName: propAuthor, location: propLocation, publishedAt, lang = 'en',
}) => {
  const isTelugu = lang === 'te';
  const headline = propHeadline || (isTelugu && article?.headlineTe ? article.headlineTe : article?.headline) || 'Sunrise News Report';
  const summary = propSummary || (isTelugu && article?.summaryTe ? article.summaryTe : article?.summary) || '';
  const body = propBody || (isTelugu && article?.bodyTe ? article.bodyTe : article?.body) || '';
  const featuredImage = propImage || article?.featuredImage;
  const imageCaption = propCaption || article?.imageCaption;
  const categoryName = propCat || (isTelugu ? 'ముఖ్య వార్తలు' : 'Top News');
  const authorName = propAuthor || 'Sunrise News Staff';
  const location = propLocation || (isTelugu && article?.locationTe ? article.locationTe : article?.location) || 'Amaravati';
  const publicationDate = new Date(publishedAt || article?.publishedAt || Date.now());
  const dateStr = (Number.isNaN(publicationDate.getTime()) ? new Date() : publicationDate).toLocaleDateString(isTelugu ? 'te-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [clipImage, setClipImage] = useState('');
  const [preview, setPreview] = useState({scale:1,height:0});
  const paperRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const generation = useRef(0);
  const busy = useRef(false);
  const cached = useRef<{key:string;url:string} | undefined>(undefined);

  useEffect(() => {
    if (isOpen) { setClipImage(''); setError(''); setCreating(false); busy.current = false; }
    return () => { generation.current++; };
  }, [isOpen, headline]);
  useEffect(() => () => { if(cached.current) URL.revokeObjectURL(cached.current.url); }, []);
  useEffect(() => {
    if (!isOpen) return;
    const paper=paperRef.current, viewport=viewportRef.current;
    if(!paper || !viewport) return;
    const resize=()=>setPreview({scale:Math.min(1,viewport.clientWidth/768),height:paper.offsetHeight});
    const observer=new ResizeObserver(resize); observer.observe(paper); observer.observe(viewport); resize();
    return ()=>observer.disconnect();
  }, [isOpen]);
  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { if(clipImage)setClipImage('');else onClose(); } };
    document.addEventListener('keydown', escape);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener('keydown', escape); };
  }, [isOpen, onClose, clipImage]);

  if (!isOpen) return null;
  const legacyFont=STORY_FONTS.find(font=>font.name===article?.headlineTeStyle?.fontFamily);
  const headlineFamily=STORY_FONTS.find(font=>font.id===article?.typography?.headline?.font)?.family || legacyFont?.family || 'Story Noto Sans Telugu';
  const bodyFamily=STORY_FONTS.find(font=>font.id===article?.typography?.body?.font)?.family || 'Story Noto Sans Telugu';
  const summaryFamily=STORY_FONTS.find(font=>font.id===article?.typography?.summary?.font)?.family || 'Story Noto Sans Telugu';
  const readableStory: ReadableStory = { headline, summary, body, authorName, date:dateStr, image:featuredImage, imageCaption, lang, article, location, categoryName };
  const clipData: ClipData = {headline, summary, url: article?.slug ? `${getSiteUrl()}/${lang}/article/${encodeURIComponent(article.slug)}` : window.location.href, lang};
  const createClip = async () => {
    if (busy.current || !paperRef.current) return;
    const key=JSON.stringify([headline,summary,body,authorName,dateStr,featuredImage,imageCaption,location,categoryName,article?.typography,article?.headlineTeStyle]);
    if(cached.current?.key===key){setClipImage(cached.current.url);return;}
    busy.current = true; setCreating(true); setError('');
    const version = ++generation.current;
    try {
      const paper=paperRef.current;
      const [{toCanvas},fontEmbedCSS] = await Promise.all([import('html-to-image'),clipFontCss([headlineFamily,bodyFamily,summaryFamily])]);
      await Promise.all(Array.from(paper.querySelectorAll('img')).map(img=>img.decode()));
      await document.fonts.ready;
      // Capture the complete fixed-width newspaper once, independent of the phone viewport.
      const mobile=window.matchMedia('(pointer:coarse)').matches;
      const ratio=clipPixelRatio(paper.offsetWidth,paper.offsetHeight,3840,100,mobile?16000000:64000000);
      const canvas=await toCanvas(paper,{pixelRatio:ratio,fontEmbedCSS,backgroundColor:'#FAF8F3',includeQueryParams:true,style:{transform:'none',margin:'0'}});
      const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('PNG unavailable')),'image/png'));
      canvas.width=1;canvas.height=1;
      if(version!==generation.current)return;
      const encoded=pngAt300Dpi(new Uint8Array(await blob.arrayBuffer()));
      const url=URL.createObjectURL(new Blob([new Uint8Array(encoded)],{type:'image/png'}));
      if(cached.current)URL.revokeObjectURL(cached.current.url);
      cached.current={key,url};setClipImage(url);
    } catch {
      if(version===generation.current)setError(isTelugu?'క్లిప్ తయారు కాలేదు. మళ్ళీ ప్రయత్నించండి లేదా PDF ఎంచుకోండి.':'Could not create the image. Retry or choose PDF.');
    } finally { if(version===generation.current){busy.current=false;setCreating(false);} }
  };

  return <>
    <div role="dialog" aria-modal="true" aria-label="Create news clip" inert={!!clipImage} aria-hidden={!!clipImage} className="fixed inset-0 z-50 bg-black/95 flex flex-col overflow-hidden">
      <div className="bg-neutral-950 text-white px-4 py-3 border-b border-neutral-800 flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-2 font-bold mr-auto"><DashedClipIcon className="w-5 h-5 text-brand-orange" />{isTelugu?'న్యూస్ క్లిప్':'News Clip'}</div>
        <span className="text-xs text-neutral-300">300 DPI</span>
        <button type="button" onClick={onClose} aria-label="Close clip studio" className="p-2 rounded hover:bg-neutral-800"><X className="w-5 h-5" /></button>
      </div>
      {error && <p role="alert" className="bg-red-100 text-red-800 p-3 text-center">{error}</p>}
      <div className="flex-1 min-h-0 overflow-auto overscroll-contain p-3 md:p-6" style={{touchAction:'pan-y pinch-zoom'}}>
        <div ref={viewportRef} className="max-w-3xl mx-auto">
          <div style={{height:preview.height?preview.height*preview.scale:undefined,overflow:'hidden'}}>
            <div ref={paperRef} data-testid="news-clip-paper" lang={lang} style={{width:768,transform:`scale(${preview.scale})`,transformOrigin:'top left',fontFamily:'"Story Noto Sans Telugu",sans-serif',background:'#FAF8F3',color:'#202020'}}>
              <header data-testid="clip-masthead" style={{textAlign:'center',padding:'20px 24px 12px',borderBottom:'1px solid #777'}}>
                <img src="/brand/news-clip-logo.jpg" alt="Sunrise News Telugu Daily" style={{display:'block',width:448,maxWidth:'70%',height:'auto',margin:'0 auto'}} />
                <p data-testid="clip-date" style={{fontSize:13,lineHeight:1.5,margin:'10px 0 0'}}>{dateStr}</p>
              </header>
              <div data-testid="clip-news-item" style={{padding:'24px 32px 28px'}}>
                <div style={{display:'flex',justifyContent:'space-between',gap:16,fontSize:12,borderBottom:'1px solid #aaa',paddingBottom:8,marginBottom:16}}><span>{location}</span><span>{categoryName}</span></div>
                <h2 style={{...(isTelugu?headlineCSS(article?.headlineTeStyle):{}),...storyTextStyle(article?.typography?.headline),fontFamily:`"${headlineFamily}"`,fontSize:Math.max(32,article?.typography?.headline?.size || article?.headlineTeStyle?.fontSize || 36),fontWeight:article?.typography?.headline?.weight || 800,lineHeight:1.3,margin:'0 0 12px'}}><span style={isTelugu&&!article?.typography?.headline?.shape?headlineHighlightCSS(article?.headlineTeStyle):undefined}>{headline}</span></h2>
                <p style={{fontSize:12,lineHeight:1.5,margin:'0 0 16px'}}>By {authorName}</p>
                {featuredImage && <figure style={{margin:'0 0 12px'}}><img src={safeUrl(featuredImage,'/brand/news-clip-logo.jpg')} alt={headline} style={{width:'100%',height:'auto',display:'block'}} />{imageCaption && <figcaption style={{fontSize:12,lineHeight:1.5,marginTop:6}}>{imageCaption}</figcaption>}</figure>}
                {summary.trim() && (article?.typography?.summary?.shape || summary.trim()!==body.trim()) && <p style={{...storyTextStyle(article?.typography?.summary),fontFamily:`"${summaryFamily}"`,fontWeight:700,fontSize:18,lineHeight:1.6,margin:'12px 0 16px'}}>{summary}</p>}
                <div data-testid="news-clip-columns" style={{columnCount:2,columnGap:28,columnFill:'balance'}}><StoryBodyText text={body} design={{font:'noto-sans',weight:400,italic:false,underline:false,color:'#202020',align:'justify',lineHeight:1.7,letterSpacing:0,...article?.typography?.body,size:Math.max(19,article?.typography?.body?.size||19)}}/></div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="bg-black text-white p-3 flex flex-wrap justify-center gap-3 shrink-0 border-t border-neutral-800">
        <button type="button" onClick={onClose} className="px-4 py-2.5 bg-white text-slate-900 rounded-lg font-bold">{isTelugu?'రద్దు':'Cancel'}</button>
        <button type="button" onClick={()=>openReadableStoryPdf(readableStory).catch(()=>setError('Allow the PDF preview window and try again.'))} className="px-4 py-2.5 bg-slate-700 rounded-lg font-bold">PDF (sharp text)</button>
        <button type="button" disabled={creating} onClick={createClip} className="px-4 py-2.5 bg-[#990000] disabled:opacity-50 rounded-lg font-bold" aria-busy={creating}>{creating?(isTelugu?'తయారు అవుతోంది…':'Creating…'):(isTelugu?'క్లిప్ తయారు చేయండి':'Create News Clip')}</button>
      </div>
    </div>
    <NewsClipResultModal isOpen={!!clipImage} onClose={()=>{setClipImage('');onClose();}} clipData={clipData} imageDataUrl={clipImage} readableStory={readableStory}/>
  </>;
};

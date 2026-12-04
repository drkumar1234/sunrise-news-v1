import { storyShapeSource } from './story-shapes';
import type { Article, Language } from '@/types';
import { escapeHtml, safeUrl } from './content-safety';
import { formatStoryBody } from './story-body';
import { STORY_FONTS, storyTextStyle } from './story-typography';
import { headlineCSS, headlineHighlightCSS } from './headline-style';

export interface ReadableStory {
  headline: string; summary: string; body: string; authorName: string; date: string;
  image?: string; imageCaption?: string; lang: Language; article?: Article; location?: string; categoryName?: string;
}
const css = (values: Record<string, unknown>) => escapeHtml(Object.entries(values).filter(([,value])=>value!==undefined).map(([key,value])=>key.replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase())+':'+String(value)).join(';'));
/** Keep a full-size story on one PDF page, including print margins and rounding allowance. */
export function singlePageHeightMm(contentHeightPx: number): number {
  const height = Math.ceil(contentHeightPx * 25.4 / 96 + 20.5);
  if (!Number.isFinite(contentHeightPx) || contentHeightPx <= 0 || height > 5080) throw new Error('This story exceeds the single-page PDF size limit.');
  return height;
}
/** Only story data is rendered: ads, sidebars, controls and website navigation cannot enter this document. */
export function readableStoryHtml(story: ReadableStory, stylesheets: string[], origin: string): string {
  const headingFamily=STORY_FONTS.find(font=>font.id===story.article?.typography?.headline?.font)?.family || STORY_FONTS.find(font=>font.name===story.article?.headlineTeStyle?.fontFamily)?.family || 'Story Noto Sans Telugu';
  const heading = {...(story.lang === 'te' ? headlineCSS(story.article?.headlineTeStyle) : {}), ...storyTextStyle(story.article?.typography?.headline),fontFamily:'"'+headingFamily+'"',fontSize:Math.max(32,story.article?.typography?.headline?.size || story.article?.headlineTeStyle?.fontSize || 36)+'px',fontWeight:story.article?.typography?.headline?.weight || 800,lineHeight:1.3};
  const bodyStyle = {...storyTextStyle(story.article?.typography?.body), fontSize: Math.max(19, story.article?.typography?.body?.size || 19)+'px', lineHeight:1.7,textAlign:story.article?.typography?.body?.align || 'justify'};
  const image = safeUrl(story.image, '');
  const shapeSources=Array.from(new Set([storyShapeSource(story.article?.typography?.headline?.shape),storyShapeSource(story.article?.typography?.summary?.shape)].filter((src):src is string=>!!src)));
  const shapePreload=shapeSources.map(src=>`<img src="${escapeHtml(src)}" alt="" style="display:none">`).join('');
  return `<!doctype html><html lang="${story.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><base href="${escapeHtml(origin)}/"><title>${escapeHtml(story.headline)}</title>${stylesheets.map(url=>`<link rel="stylesheet" href="${escapeHtml(safeUrl(url, ''))}">`).join('')}<style>
    @page{size:A4 portrait;margin:12mm}*{box-sizing:border-box}html,body{margin:0;background:#faf8f3;color:#202020;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    body{font-family:'Story Noto Sans Telugu',sans-serif}.export-tools{position:sticky;top:0;padding:16px;background:#0f172a;color:white;font:16px Arial,sans-serif}.export-tools button{background:#fff;color:#0f172a;border:0;border-radius:6px;padding:10px 16px;font-weight:bold;cursor:pointer}.export-tools p{margin:8px 0 0}
    .readable-story{max-width:768px;margin:auto;padding:0 24px 24px}.readable-masthead{margin:0 -24px 24px;background:#faf8f3;text-align:center;break-inside:avoid}.readable-brand{padding:20px 24px 12px}.readable-logo{display:block;width:62%;max-width:448px;height:auto;margin:0 auto}.readable-date{font-size:14px;font-weight:600;line-height:1.7;margin:12px 0 0}.readable-rule{height:1px;background:#777}.readable-meta{font-size:12px;margin:0 0 16px;line-height:1.5;color:#334155}.readable-story h1{font-size:38px;line-height:1.45;margin:16px 0;overflow-wrap:anywhere}.readable-photo{display:block;width:100%;height:auto;margin:16px auto 12px}.readable-summary{font-size:18px;line-height:1.6;font-weight:700;margin:12px 0 16px}.readable-story figure{margin:0}.readable-story figcaption{font-size:12px;color:#475569;margin-bottom:18px}
    .readable-location{display:flex;justify-content:space-between;gap:16px;font-size:12px;border-bottom:1px solid #aaa;padding-bottom:8px;margin-bottom:16px}.readable-columns{column-count:2;column-gap:28px;column-fill:balance}
    @media print{body{background:#faf8f3!important;color:#202020!important}.export-tools{display:none!important}main.readable-story{max-width:none!important;width:100%!important;margin:0!important;padding:0!important}.readable-masthead{margin-left:0;margin-right:0}h1,h2,h3{break-after:avoid}p{orphans:3;widows:3}figure{break-inside:avoid}}
    </style></head><body><nav class="export-tools no-print"><button id="save-sharp-pdf" disabled>Save as PDF / Print</button><p id="export-ready">Preparing fonts and images…</p><p>Choose “Save as PDF” in the print dialog. This document contains selectable text; photos retain their original resolution.</p></nav><main class="readable-story">${shapePreload}<header class="readable-masthead"><div class="readable-brand"><img class="readable-logo" src="/brand/news-clip-logo.jpg" alt="Sunrise News"><p class="readable-date">${escapeHtml(story.date)}</p></div><div class="readable-rule"></div></header><div class="readable-location"><span>${escapeHtml(story.location || '')}</span><span>${escapeHtml(story.categoryName || '')}</span></div><h1 style="${css(heading)}"><span style="${css(story.lang==='te' && !story.article?.typography?.headline?.shape ? {...headlineHighlightCSS(story.article?.headlineTeStyle)} : {})}">${escapeHtml(story.headline)}</span></h1><p class="readable-meta">By ${escapeHtml(story.authorName)}</p>${image?`<figure><img class="readable-photo" src="${escapeHtml(image)}" alt="${escapeHtml(story.headline)}">${story.imageCaption?`<figcaption>${escapeHtml(story.imageCaption)}</figcaption>`:''}</figure>`:''}${story.summary.trim()&&(story.article?.typography?.summary?.shape||story.summary.trim()!==story.body.trim())?`<p class="readable-summary" style="${css({...storyTextStyle(story.article?.typography?.summary),fontSize:'18px',fontWeight:700,lineHeight:1.6})}">${escapeHtml(story.summary)}</p>`:''}<div class="readable-columns"><div class="story-body-text" style="${css(bodyStyle)}">${formatStoryBody(story.body)}</div></div></main></body></html>`;
}

export async function openReadableStoryPdf(story: ReadableStory): Promise<void> {
  const view = window.open(new URL('/print-preview.html', window.location.origin).href, '_blank');
  if (!view) throw new Error('Allow the PDF preview window and try again.');
  view.opener = null;
  await new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error('The PDF preview did not load. Please try again.')), 20000);
    view.addEventListener('load', () => { window.clearTimeout(timeout); resolve(); }, {once:true});
  });
  const stylesheets = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).map(link=>link.href);
  view.document.open();
  view.document.write(readableStoryHtml(story, stylesheets, window.location.origin));
  view.document.close();
  await new Promise<void>(resolve=>{if(view.document.readyState==='complete')resolve();else view.addEventListener('load',()=>resolve(),{once:true});});
  await view.document.fonts.ready;
  await Promise.all(Array.from(view.document.images).map(image=>image.decode().catch(()=>undefined)));
  // Measure at the exact printable width, so the saved page needs no text scaling.
  const main = view.document.querySelector<HTMLElement>('main.readable-story')!;
  main.style.cssText = 'display:flow-root;width:186mm;max-width:none;padding:0;margin:0 auto';
  const masthead = view.document.querySelector<HTMLElement>('.readable-masthead')!;
  masthead.style.marginLeft = '0'; masthead.style.marginRight = '0';
  const finalBlock = main.querySelector<HTMLElement>('.story-body-text > :last-child');
  if (finalBlock) finalBlock.style.marginBottom = '0';
  // FontFaceSet.ready can resolve before the new document's first layout. Load
  // every used font explicitly at the final width before measuring the page.
  const fontSpecs = new Set(Array.from(main.querySelectorAll<HTMLElement>('h1,h2,h3,p,li,blockquote,span,.story-body-text')).map(element => {
    const style = view.getComputedStyle(element);
    return `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  }));
  await Promise.all(Array.from(fontSpecs).map(font => view.document.fonts.load(font, main.textContent || 'Telugu')));
  await view.document.fonts.ready;
  await new Promise<void>(resolve => view.requestAnimationFrame(() => view.requestAnimationFrame(() => resolve())));
  const pageStyle = view.document.createElement('style');
  view.document.head.appendChild(pageStyle);
  const updatePageSize = () => {
    pageStyle.textContent = `@page{size:210mm ${singlePageHeightMm(main.getBoundingClientRect().height)}mm;margin:12mm 12mm 8mm}@media print{main.readable-story{width:186mm!important}}`;
  };
  updatePageSize();
  view.addEventListener('beforeprint', updatePageSize);
  const button = view.document.getElementById('save-sharp-pdf') as HTMLButtonElement;
  button.disabled = false;
  button.onclick = () => { updatePageSize(); view.print(); };
  view.document.getElementById('export-ready')!.textContent = 'Ready: one continuous page, sharp text, no ads. Save as PDF using the document’s custom page size.';
}

'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { adminRequest } from '@/lib/admin-client';
import { safeUrl } from '@/lib/content-safety';
import { EPAPER_SHEET, type EpaperCandidate, type EpaperStory } from '@/lib/epaper-generator';
import type { EpaperAssets } from '@/lib/epaper-pdf';

function indiaDate(){const values=new Intl.DateTimeFormat('en',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(key=>values.find(part=>part.type===key)?.value).join('-');}
async function bytes(url:string){const response=await fetch(url,{credentials:'same-origin'});if(!response.ok)throw new Error('An edition asset could not be loaded.');return new Uint8Array(await response.arrayBuffer());}
async function photoBytes(url:string){
  const source=await bytes(url);
  if((source[0]===0xff&&source[1]===0xd8)||(source[0]===137&&source[1]===80))return source;
  const objectUrl=URL.createObjectURL(new Blob([new Uint8Array(source)]));
  try{
    const image=new Image();image.src=objectUrl;await image.decode();
    const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
    const context=canvas.getContext('2d');if(!context)throw new Error('Photo conversion unavailable.');context.fillStyle='white';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0);
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('Photo conversion failed.')),'image/jpeg',.96));canvas.width=1;canvas.height=1;
    return new Uint8Array(await blob.arrayBuffer());
  }finally{URL.revokeObjectURL(objectUrl);}
}
export function EpaperGenerator({items}:{items:EpaperCandidate[]}){
  const [selected,setSelected]=useState<string[]>([]),[date,setDate]=useState(indiaDate),[language,setLanguage]=useState<'te'|'en'>('te');
  const [search,setSearch]=useState(''),[category,setCategory]=useState(''),[busy,setBusy]=useState(false),[progress,setProgress]=useState(''),[error,setError]=useState('');
  const [warnings,setWarnings]=useState<string[]>([]),[result,setResult]=useState<{url:string;pages:number;size:number;filename:string}|null>(null);
  const active=useRef(true);
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  useEffect(()=>()=>{if(result)URL.revokeObjectURL(result.url);},[result]);
  const filtered=useMemo(()=>items.filter(item=>(!category||item.category===category)&&`${item.headline} ${item.headlineTe||''} ${item.category}`.toLocaleLowerCase().includes(search.toLocaleLowerCase())),[items,search,category]);
  const title=(item:EpaperCandidate)=>language==='te'?item.headlineTe||item.headline:item.headline;
  const invalidate=()=>{setResult(null);setWarnings([]);setError('');};
  const toggle=(id:string)=>{invalidate();setSelected(current=>current.includes(id)?current.filter(value=>value!==id):current.length<15?[...current,id]:current);};
  const move=(index:number,delta:number)=>{invalidate();setSelected(current=>{const next=[...current];[next[index],next[index+delta]]=[next[index+delta],next[index]];return next;});};
  const generate=async()=>{
    if(busy||selected.length<10||selected.length>15)return;
    invalidate();setBusy(true);setProgress('Checking selected published stories…');
    try{
      const [{stories},renderer]=await Promise.all([
        adminRequest<{stories:EpaperStory[]}>('/api/admin/epaper-generator',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:selected,date,language})}),
        import('@/lib/epaper-pdf'),
      ]);
      setProgress('Loading logo and Telugu fonts…');
      const [logo,bodyFont,headingFont]=await Promise.all([bytes('/brand/epaper-masthead.jpg'),bytes('/fonts/story/noto-sans.ttf'),bytes('/fonts/story/ramabhadra.ttf')]);
      const assets:EpaperAssets={logo,bodyFont,headingFont,images:{}};const missing:string[]=[];
      for(let start=0;start<stories.length;start+=3){
        setProgress(`Loading story photos ${Math.min(start+3,stories.length)} / ${stories.length}…`);
        await Promise.all(stories.slice(start,start+3).map(async story=>{
          if(!story.image)return;const url=safeUrl(story.image,'');
          try{if(!url)throw new Error('Invalid photo');assets.images[story.id]=await photoBytes(url);}catch{missing.push(`Photo unavailable: ${story.title}`);}
        }));
      }
      setProgress('Laying out the E-Paper…');
      const generated=await renderer.createEpaperPdf(stories,date,language,assets,(done,total)=>setProgress(`Arranging stories ${done} / ${total}…`));
      if(!active.current)return;
      setWarnings(missing);
      const url=URL.createObjectURL(new Blob([new Uint8Array(generated.bytes)],{type:'application/pdf'}));
      setResult({url,pages:generated.pages,size:generated.bytes.length,filename:`Sunrise-News-Epaper-${date}.pdf`});setProgress('E-Paper ready to download.');
    }catch(cause){setError(cause instanceof Error?cause.message:'Unable to generate the E-Paper. Please retry.');setProgress('');}
    finally{setBusy(false);}
  };
  return <div className="max-w-7xl mx-auto space-y-6">
    <div><Link href="/admin" className="text-sm text-brand-orange font-semibold">← Editorial dashboard</Link><h1 className="text-3xl font-black mt-3">Generate E-Paper</h1><p className="text-slate-600 mt-2">Select 10–15 published stories and arrange their reading order.</p></div>
    <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <div className="grid sm:grid-cols-3 gap-4">
        <label className="text-sm font-semibold">Edition date<input aria-label="Edition date" type="date" value={date} disabled={busy} onChange={event=>{invalidate();setDate(event.target.value);}} className="block w-full border rounded-lg p-2.5 mt-2"/></label>
        <label className="text-sm font-semibold">Edition language<select aria-label="Edition language" value={language} disabled={busy} onChange={event=>{invalidate();setLanguage(event.target.value as 'te'|'en');}} className="block w-full border rounded-lg p-2.5 mt-2"><option value="te">తెలుగు</option><option value="en">English</option></select></label>
        <div className="text-sm"><p className="font-semibold">Sheet size</p><p className="mt-2 font-bold">{EPAPER_SHEET.widthCm} cm × {EPAPER_SHEET.heightCm} cm</p><p className="text-xs text-slate-500 mt-1">3.2 m × 5.3 m · 300-DPI print target</p></div>
      </div>
      <p className="text-xs text-slate-500">Embedded vector text stays clear when zoomed. The logo and photos retain their source detail. Full stories continue onto additional sheets when needed; every sheet includes the logo and edition date.</p>
    </section>
    <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b space-y-3"><h2 className="font-bold text-lg">Published news ({items.length})</h2><div className="flex flex-col sm:flex-row gap-3"><input aria-label="Search published news" placeholder="Search headlines…" value={search} onChange={event=>setSearch(event.target.value)} className="border rounded-lg p-2.5 flex-1 min-w-0"/><select aria-label="Filter category" value={category} onChange={event=>setCategory(event.target.value)} className="border rounded-lg p-2.5"><option value="">All categories</option>{Array.from(new Set(items.map(item=>item.category))).sort().map(value=><option key={value}>{value}</option>)}</select></div></div>
        <div className="max-h-[65vh] overflow-auto divide-y">{filtered.map(item=><label key={item.id} className={`flex items-start gap-3 p-4 cursor-pointer ${selected.includes(item.id)?'bg-orange-50':'hover:bg-slate-50'}`}><input type="checkbox" aria-label={`Select ${title(item)}`} checked={selected.includes(item.id)} disabled={busy||(!selected.includes(item.id)&&selected.length===15)} onChange={()=>toggle(item.id)} className="mt-1 w-5 h-5 accent-orange-600 shrink-0"/><span><span className="block font-semibold leading-relaxed" lang={language}>{title(item)}</span><span className="block text-xs text-slate-500 mt-1">{item.category} · {new Date(item.date).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})}</span></span></label>)}{!filtered.length&&<p className="p-6 text-slate-500">No published stories match this search.</p>}</div>
      </section>
      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 lg:sticky lg:top-4">
        <div className="flex justify-between gap-2"><h2 className="font-bold text-lg">Selected stories</h2><span className="font-bold tabular-nums" role="status" aria-label="Selected story count">{selected.length} / 15</span></div>
        <p className="text-xs text-slate-500">Select at least 10. Use the arrows to set the order in the E-Paper.</p>
        <ol className="max-h-80 overflow-auto space-y-3">{selected.map((id,index)=>{const item=items.find(value=>value.id===id);return <li key={id} className="text-sm border-b pb-3"><p className="font-semibold leading-relaxed" lang={language}>{index+1}. {item?title(item):'Story no longer available'}</p><div className="flex gap-2 mt-2"><button type="button" aria-label={`Move story ${index+1} up`} disabled={busy||index===0} onClick={()=>move(index,-1)} className="border rounded px-3 py-1 disabled:opacity-30">↑</button><button type="button" aria-label={`Move story ${index+1} down`} disabled={busy||index===selected.length-1} onClick={()=>move(index,1)} className="border rounded px-3 py-1 disabled:opacity-30">↓</button><button type="button" disabled={busy} onClick={()=>toggle(id)} className="text-red-700 px-2 py-1">Remove</button></div></li>;})}</ol>
        <button type="button" disabled={busy||selected.length<10||selected.length>15||!date} onClick={generate} className="w-full bg-brand-orange text-white rounded-xl px-4 py-3 font-bold disabled:opacity-40" aria-busy={busy}>{busy?'Generating…':'Generate E-Paper PDF'}</button>
        {progress&&<p className="text-sm text-slate-600" role="status">{progress}</p>}{error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
        {result&&<div className="space-y-3 border-t pt-4"><p className="text-sm font-semibold">Ready · {result.pages} {result.pages===1?'page':'pages'} · {(result.size/1024/1024).toFixed(1)} MB</p><a href={result.url} download={result.filename} className="block text-center bg-slate-900 text-white rounded-xl px-4 py-3 font-bold">Download E-Paper PDF</a><a href={result.url} target="_blank" rel="noopener noreferrer" className="block text-center text-sm text-brand-orange underline">Open PDF preview</a></div>}
        {!!warnings.length&&<div className="text-xs text-amber-800 space-y-2" role="alert"><p className="font-bold">Some photos could not be loaded. All story text is included.</p>{warnings.map(value=><p key={value}>{value}</p>)}</div>}
      </section>
    </div>
  </div>;
}

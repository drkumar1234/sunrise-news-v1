require('./helpers/register-server-ts.cjs');
const {test}=require('node:test');const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {PDFDocument,PDFName}=require('pdf-lib');
const {editionSelection}=require('../src/lib/epaper-generator.ts');
const {createEpaperPdf}=require('../src/lib/epaper-pdf.ts');
test('E-Paper selection rejects duplicates, invalid counts and invalid dates',()=>{
  const input={ids:Array.from({length:10},(_,i)=>String(i)),date:'2026-12-03',language:'te'};
  assert.deepEqual(editionSelection(input).ids,input.ids);
  assert.throws(()=>editionSelection({...input,ids:Array(10).fill('same')}));
  assert.equal(editionSelection({...input,ids:Array.from({length:60},(_,i)=>String(i))}).ids.length,60);
  assert.throws(()=>editionSelection({...input,ids:Array.from({length:61},(_,i)=>String(i))}));
  assert.throws(()=>editionSelection({...input,ids:input.ids.slice(0,9)}));
  assert.throws(()=>editionSelection({...input,date:'2026-02-30'}));
});
test('E-Paper PDF keeps exact large-format size, embedded fonts, and full story pagination',async()=>{
  const assets={logo:new Uint8Array(await readFile('public/brand/epaper-masthead.jpg')),bodyFont:new Uint8Array(await readFile('public/fonts/story/noto-sans.ttf')),headingFont:new Uint8Array(await readFile('public/fonts/story/ramabhadra.ttf')),images:{}};
  const stories=Array.from({length:60},(_,i)=>({id:String(i),title:'తెలుగు వార్తలు '+i,summary:'సన్‌రైజ్ న్యూస్',body:('పూర్తి వార్త ప్రజలకు అందుబాటులో ఉంటుంది. తెలుగు అక్షరాలు స్పష్టంగా కనిపిస్తాయి.\n').repeat(12)+' END-STORY-'+i,author:'Reporter',category:'ఆంధ్రప్రదేశ్',location:'అమరావతి',image:'',imageCaption:''}));
  const result=await createEpaperPdf(stories,'2026-12-03','te',assets);
  const document=await PDFDocument.load(result.bytes);assert.equal(result.pages,4);assert.equal(result.usedColumns,16);assert.ok(result.lastColumnFill>.8,'The final column must be substantially filled, not mostly blank');assert.equal(document.getPageCount(),result.pages);
  for(const page of document.getPages()){
    const unit=page.node.get(PDFName.of('UserUnit')).asNumber();
    assert.ok(Math.abs(page.getWidth()*unit*25.4/72-3200)<.01);
    assert.ok(Math.abs(page.getHeight()*unit*25.4/72-5300)<.01);
    assert.ok(page.node.Resources().get(PDFName.of('Font')));
  }
  const {extractText}=await import('unpdf');
  const extracted=await extractText(new Uint8Array(result.bytes),{mergePages:true});
  for(let i=0;i<60;i++)assert.ok(extracted.text.replace(/\s/g,'').includes('END-STORY-'+i),'Every final story line must survive pagination.');
});

const {editionInlineRuns,editionBodyBlocks}=require('../src/lib/epaper-rich-text.ts');
const {editionStories,editionFontIds}=require('../src/lib/epaper-generator.ts');
const {DEFAULT_TEXT_DESIGNS}=require('../src/lib/story-typography.ts');
const {editionPhotoDimensions,editionPhotoTarget,editionAssetBytes,editionDeadline,EDITION_ASSET_LIMITS}=require('../src/lib/epaper-assets.ts');
test('edition projection retains saved typography and shared body formatting without interpreting raw HTML',()=>{
  const typography={headline:{...DEFAULT_TEXT_DESIGNS.headline,font:'noto-serif',color:'#123456',align:'center'}};
  const article={id:'styled',status:'published',headline:'Styled',summary:'',body:'Body',authorId:'a',categoryId:'c',location:'',featuredImage:'',imageCaption:'',typography};
  const [story]=editionStories([article],['styled'],'en',[],[]);assert.deepEqual(story.typography,typography);assert.deepEqual(editionFontIds([story]),['noto-serif']);
  const blocks=editionBodyBlocks('## Heading\n**Bold** and *italic* and \x60code\x60\n1. First\n2. Second\n> Quote\n<script>bad()</script>');
  assert.equal(blocks[0].kind,'heading');assert.ok(blocks[1].runs.some(run=>run.bold&&run.text==='Bold'));assert.ok(blocks[1].runs.some(run=>run.italic&&run.text==='italic'));assert.ok(blocks[1].runs.some(run=>run.code&&run.text==='code'));
  assert.equal(blocks[2].runs[0].text,'1. ');assert.equal(blocks[3].runs[0].text,'2. ');assert.equal(blocks[4].kind,'quote');assert.equal(blocks[5].runs.map(run=>run.text).join(''),'<script>bad()</script>');
});
test('photo dimensions are checked before decoding and mobile targets have a strict pixel bound',async()=>{
  const jpeg=new Uint8Array(await readFile('public/brand/epaper-masthead.jpg'));assert.deepEqual(editionPhotoDimensions(jpeg),{width:1342,height:454,kind:'jpeg'});
  const png=new Uint8Array(24);png.set([137,80,78,71,13,10,26,10]);const view=new DataView(png.buffer);view.setUint32(16,8000);view.setUint32(20,4000);assert.equal(editionPhotoDimensions(png).width,8000);
  const target=editionPhotoTarget(8000,4000);assert.ok(target.width*target.height<=EDITION_ASSET_LIMITS.photoPixels);assert.equal(target.width/target.height,2);assert.throws(()=>editionPhotoTarget(10000,10000));assert.throws(()=>editionPhotoDimensions(new Uint8Array(10)));
});
test('asset downloads enforce actual streamed bytes, and cancellation cleans late bitmap results',async()=>{
  const previous=global.fetch;
  try{global.fetch=async()=>new Response(new Uint8Array(25));await assert.rejects(()=>editionAssetBytes('/photo',new AbortController().signal,20),/size limit/);
    const controller=new AbortController();let resolve;let released=0;const pending=new Promise(done=>{resolve=done;});const deadline=editionDeadline(pending,controller.signal,()=>released++);controller.abort();await assert.rejects(()=>deadline);resolve({});await new Promise(done=>setImmediate(done));assert.equal(released,1);
  }finally{global.fetch=previous;}
});
test('styled PDF embeds the selected font, keeps source text metadata and reports true image DPI',async()=>{
  const assets={logo:new Uint8Array(await readFile('public/brand/epaper-masthead.jpg')),bodyFont:new Uint8Array(await readFile('public/fonts/story/noto-sans.ttf')),headingFont:new Uint8Array(await readFile('public/fonts/story/ramabhadra.ttf')),fonts:{'noto-serif':new Uint8Array(await readFile('public/fonts/story/noto-serif.ttf'))},images:{}};
  const design={...DEFAULT_TEXT_DESIGNS.headline,font:'noto-serif',color:'#123456',italic:true,underline:true,align:'center',size:30};
  const stories=Array.from({length:10},(_,i)=>({id:String(i),title:'తెలుగు Styled '+i,summary:'Summary',body:'**Bold** and *italic* text.\n> A quote.',author:'Reporter',category:'News',location:'',image:'',imageCaption:'',typography:{headline:design}}));
  const result=await createEpaperPdf(stories,'2026-12-03','te',assets);assert.ok(result.warnings.some(value=>value.includes('11 DPI')));assert.ok(result.warnings.some(value=>value.includes('synthesized')));
  const {decodePDFRawStream}=require('pdf-lib');const doc=await PDFDocument.load(result.bytes);const page=doc.getPages()[0];let content='';const streams=page.node.Contents();for(let i=0;i<streams.size();i++)content+=Buffer.from(decodePDFRawStream(doc.context.lookup(streams.get(i))).decode()).toString('utf8');assert.match(content,/ActualText/);assert.match(content,/0\.070588/);assert.match(content,/0\.22/);
  const fontNames=page.node.Resources().get(PDFName.of('Font')).keys().map(key=>page.node.Resources().get(PDFName.of('Font')).lookup(key).get(PDFName.of('BaseFont')).toString()).join(' ');assert.match(fontNames,/Serif/i);
});

test('E-Paper retains a single shape behind headline and summary with all text intact',async()=>{
 const assets={logo:new Uint8Array(await readFile('public/brand/epaper-masthead.jpg')),bodyFont:new Uint8Array(await readFile('public/fonts/story/noto-sans.ttf')),headingFont:new Uint8Array(await readFile('public/fonts/story/ramabhadra.ttf')),images:{},shapes:{'shape-02':new Uint8Array(await readFile('public/shapes/story-02.jpg')),'shape-01':new Uint8Array(await readFile('public/shapes/story-01.jpg'))}};
 const stories=Array.from({length:10},(_,i)=>({id:String(i),title:'Shaped headline '+i,summary:'Shaped summary '+i,body:'Complete body '+i,author:'Reporter',category:'News',location:'',image:'',imageCaption:'',typography:{headline:{...DEFAULT_TEXT_DESIGNS.headline,shape:'shape-02',color:'#ffffff'},summary:{...DEFAULT_TEXT_DESIGNS.summary,shape:'shape-01'}}}));
 const result=await createEpaperPdf(stories,'2026-12-04','en',assets);const {extractText}=await import('unpdf');const text=(await extractText(new Uint8Array(result.bytes),{mergePages:true})).text.replace(/\s/g,'');for(let i=0;i<10;i++){assert.ok(text.includes('Shapedheadline'+i));assert.ok(text.includes('Shapedsummary'+i));assert.ok(text.includes('Completebody'+i));}
 assert.ok(result.warnings.some(w=>w.includes('Shape backgrounds')));await assert.rejects(()=>createEpaperPdf(stories,'2026-12-04','en',{...assets,shapes:{}}),/selected shape/);
});

test('an edition that exceeds four readable pages fails instead of returning truncated news',async()=>{
 const assets={logo:new Uint8Array(await readFile('public/brand/epaper-masthead.jpg')),bodyFont:new Uint8Array(await readFile('public/fonts/story/noto-sans.ttf')),headingFont:new Uint8Array(await readFile('public/fonts/story/ramabhadra.ttf')),images:{}};
 const stories=Array.from({length:60},(_,i)=>({id:String(i),title:'Full story '+i,summary:'Summary',body:'Detailed reporting for every reader. '.repeat(400),author:'Reporter',category:'News',location:'',image:'',imageCaption:''}));
 await assert.rejects(()=>createEpaperPdf(stories,'2026-12-04','en',assets),/cannot fit within four readable pages/);
});

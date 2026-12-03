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
  assert.throws(()=>editionSelection({...input,ids:Array.from({length:16},(_,i)=>String(i))}));
  assert.throws(()=>editionSelection({...input,date:'2026-02-30'}));
});
test('E-Paper PDF keeps exact large-format size, embedded fonts, and full story pagination',async()=>{
  const assets={logo:new Uint8Array(await readFile('public/brand/epaper-masthead.jpg')),bodyFont:new Uint8Array(await readFile('public/fonts/story/noto-sans.ttf')),headingFont:new Uint8Array(await readFile('public/fonts/story/ramabhadra.ttf')),images:{}};
  const stories=Array.from({length:10},(_,i)=>({id:String(i),title:'తెలుగు వార్తలు '+i,summary:'సన్‌రైజ్ న్యూస్',body:('పూర్తి వార్త ప్రజలకు అందుబాటులో ఉంటుంది. తెలుగు అక్షరాలు స్పష్టంగా కనిపిస్తాయి.\n').repeat(35)+' END-STORY-'+i,author:'Reporter',category:'ఆంధ్రప్రదేశ్',location:'అమరావతి',image:'',imageCaption:''}));
  const result=await createEpaperPdf(stories,'2026-12-03','te',assets);
  const document=await PDFDocument.load(result.bytes);assert.ok(result.pages>1);assert.equal(document.getPageCount(),result.pages);
  for(const page of document.getPages()){
    const unit=page.node.get(PDFName.of('UserUnit')).asNumber();
    assert.ok(Math.abs(page.getWidth()*unit*25.4/72-3200)<.01);
    assert.ok(Math.abs(page.getHeight()*unit*25.4/72-5300)<.01);
    assert.ok(page.node.Resources().get(PDFName.of('Font')));
  }
  const {extractText}=await import('unpdf');
  const extracted=await extractText(new Uint8Array(result.bytes),{mergePages:true});
  for(let i=0;i<10;i++)assert.ok(extracted.text.replace(/\s/g,'').includes('END-STORY-'+i),'Every final story line must survive pagination.');
});
